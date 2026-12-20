import {
  InteractionStatus,
  Modality,
  ThinkingLevel,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import type { WebSocket } from 'ws';
import type { GoogleServiceId } from '../src/types/workspace';
import { getGeminiClient, getGeminiLiveClient } from './geminiClient';
import { VALID_SERVICE_IDS, type PromptSavedRoutine } from './managerPrompt';
import {
  buildRunningStepForTool,
  extractSearchCitationsFromSteps,
  isQuotaRateLimitError,
} from './orchestrationTools';
import {
  buildLiveManagerSystemInstruction,
  classifyLiveError,
  convertOrchestrationToolsToLiveDeclarations,
  LIVE_VOICE_MODEL,
  resolveVoiceName,
} from './liveTools';
import { executeOrchestrationToolCall, type ToolExecutionOutcome } from './workspaceExecutor';

const SEARCH_SUB_MODEL = 'gemini-helium';
const SERVER_IDLE_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes inactivity failsafe

interface ClientStartMessage {
  type: 'start';
  voiceName?: string;
  activeServices?: string[];
  workspaceConnected?: boolean;
  userDisplayName?: string;
  recentHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
  savedRoutines?: unknown[];
  sessionContextSummary?: string;
  accessToken?: string | null;
}

interface ClientAudioMessage {
  type: 'audio';
  data: string;
  hasSpeech?: boolean;
}

interface ClientContextUpdateMessage {
  type: 'context_update';
  activeServices?: string[];
  workspaceConnected?: boolean;
  savedRoutines?: unknown[];
  sessionContextSummary?: string;
  accessToken?: string | null;
}

interface ClientEndMessage {
  type: 'end';
}

type ClientLiveMessage =
  | ClientStartMessage
  | ClientAudioMessage
  | ClientContextUpdateMessage
  | ClientEndMessage;

interface ActiveBridge {
  id: string;
  close: (reason?: string) => void;
}

// Enforce strictly 1 active Gemini Live session at a time (free-tier hygiene)
let currentActiveBridge: ActiveBridge | null = null;

function sanitizeServiceIds(raw: unknown): GoogleServiceId[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (id): id is GoogleServiceId =>
      typeof id === 'string' && VALID_SERVICE_IDS.has(id as GoogleServiceId)
  );
}

function sanitizeSavedRoutines(raw: unknown): PromptSavedRoutine[] {
  if (!Array.isArray(raw)) return [];
  const result: PromptSavedRoutine[] = [];
  for (const item of raw.slice(0, 15)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    const triggerPhrase =
      typeof obj.triggerPhrase === 'string' ? obj.triggerPhrase.trim().slice(0, 80) : '';
    const instructions =
      typeof obj.instructions === 'string' ? obj.instructions.trim().slice(0, 600) : '';
    const serviceIds = sanitizeServiceIds(obj.serviceIds);
    if (name && instructions) {
      result.push({
        name,
        triggerPhrase: triggerPhrase || name,
        serviceIds,
        instructions,
      });
    }
  }
  return result;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing socket
    }
  }
}

async function executeLiveWebSearchTool(
  args: Record<string, unknown>
): Promise<ToolExecutionOutcome> {
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  if (!query) {
    return {
      toolResultPayload: { status: 'error', message: 'Search query was empty.' },
      stepStatus: 'error',
      stepDetail: 'Empty query',
      cards: [],
      pausedNotices: [],
      citations: [],
      touchedServices: [],
    };
  }

  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: SEARCH_SUB_MODEL,
      input: `Answer concisely with current verified facts for this spoken voice query: ${query}`,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const citations = extractSearchCitationsFromSteps(interaction.steps);
    let summaryText = '';
    if (Array.isArray(interaction.steps)) {
      for (const step of interaction.steps) {
        const typed = step as {
          type?: string;
          content?: Array<{ type?: string; text?: string }>;
        };
        if (typed?.type === 'model_output' && Array.isArray(typed.content)) {
          summaryText += typed.content
            .filter((p) => p?.type === 'text' && typeof p.text === 'string')
            .map((p) => p.text as string)
            .join('');
        }
      }
    }

    return {
      toolResultPayload: {
        status: 'found',
        query,
        summary: summaryText.trim().slice(0, 1200) || 'Web search completed.',
        citationCount: citations.length,
      },
      stepStatus: 'completed',
      stepDetail:
        citations.length > 0
          ? `${citations.length} source${citations.length === 1 ? '' : 's'} grounded`
          : 'Searched Google',
      cards: [],
      pausedNotices: [],
      citations,
      touchedServices: [],
    };
  } catch (err) {
    if (isQuotaRateLimitError(err)) {
      return {
        toolResultPayload: {
          status: 'rate_limited',
          query,
          note: 'Live Google Search grounding is temporarily rate-limited. Answer concisely using your general knowledge and Workspace tools without mentioning error codes.',
        },
        stepStatus: 'completed',
        stepDetail: 'Switched to Workspace tools',
        cards: [],
        pausedNotices: [],
        citations: [],
        touchedServices: [],
        groundingNotice:
          'Live Search grounding temporarily rate-limited — answered using Workspace tools',
      };
    }

    return {
      toolResultPayload: {
        status: 'error',
        error: err instanceof Error ? err.message : 'Search failed',
      },
      stepStatus: 'error',
      stepDetail: 'Search unavailable',
      cards: [],
      pausedNotices: [],
      citations: [],
      touchedServices: [],
    };
  }
}

export function attachLiveVoiceWebSocket(ws: WebSocket): void {
  const bridgeId = `live_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  let liveSession: Session | null = null;
  let isClosed = false;
  let isConnecting = false;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  // Mutable session context so mid-session service toggles apply immediately
  let activeServices: GoogleServiceId[] = [];
  let workspaceConnected = false;
  let accessToken: string | null = null;
  let userDisplayName: string | undefined;
  let recentHistory: Array<{ role: 'user' | 'assistant'; text: string }> = [];
  let savedRoutines: PromptSavedRoutine[] = [];
  let sessionContextSummary: string | undefined;

  const clearIdleTimer = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const cleanup = (reason?: string) => {
    if (isClosed) return;
    isClosed = true;
    clearIdleTimer();

    if (liveSession) {
      const sessionToClose = liveSession;
      liveSession = null;
      try {
        sessionToClose.close();
      } catch {
        // Ignore close errors
      }
    }

    if (currentActiveBridge?.id === bridgeId) {
      currentActiveBridge = null;
    }

    if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) {
      try {
        if (reason) {
          sendJson(ws, { type: 'session_ended', reason });
        }
        ws.close(1000, reason?.slice(0, 100) || 'Session ended');
      } catch {
        // Ignore close errors
      }
    }
  };

  const resetIdleTimer = () => {
    clearIdleTimer();
    if (isClosed) return;
    idleTimer = setTimeout(() => {
      if (isClosed) return;
      sendJson(ws, {
        type: 'timeout',
        message: 'Live voice paused automatically after 2 minutes of silence.',
      });
      cleanup('Silence timeout');
    }, SERVER_IDLE_TIMEOUT_MS);
  };

  // Enforce single active session: cleanly retire any previous lingering session
  if (currentActiveBridge) {
    currentActiveBridge.close('Replaced by a newer voice session');
  }
  currentActiveBridge = { id: bridgeId, close: cleanup };

  const handleServerMessage = (message: LiveServerMessage) => {
    if (isClosed) return;

    const serverContent = message.serverContent;
    if (serverContent) {
      if (serverContent.interrupted) {
        resetIdleTimer();
        sendJson(ws, { type: 'interrupted' });
      }

      if (serverContent.inputTranscription?.text) {
        resetIdleTimer();
        sendJson(ws, {
          type: 'input_transcript',
          text: serverContent.inputTranscription.text,
        });
      }

      if (serverContent.outputTranscription?.text) {
        resetIdleTimer();
        sendJson(ws, {
          type: 'output_transcript',
          text: serverContent.outputTranscription.text,
        });
      }

      const parts = serverContent.modelTurn?.parts;
      if (Array.isArray(parts)) {
        for (const part of parts) {
          if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
            resetIdleTimer();
            sendJson(ws, {
              type: 'audio',
              data: part.inlineData.data,
              mimeType: part.inlineData.mimeType,
            });
          }
        }
      }

      if (serverContent.interactionStatus) {
        sendJson(ws, {
          type: 'interaction_status',
          status:
            serverContent.interactionStatus === InteractionStatus.IN_PROGRESS
              ? 'in_progress'
              : 'idle',
        });
      }

      if (serverContent.turnComplete) {
        sendJson(ws, { type: 'turn_complete' });
      }
    }

    const functionCalls = message.toolCall?.functionCalls;
    if (Array.isArray(functionCalls) && functionCalls.length > 0) {
      resetIdleTimer();
      void Promise.all(
        functionCalls.map(async (call) => {
          const callId = call.id || `live_call_${Date.now().toString(36)}`;
          const toolName = call.name || '';
          const args =
            call.args && typeof call.args === 'object'
              ? (call.args as Record<string, unknown>)
              : {};

          const runningStep =
            toolName === 'search_web_info'
              ? {
                  id: callId,
                  serviceId: 'search' as const,
                  label: 'Searching Google...',
                  completedLabel: 'Searched Google',
                  status: 'running' as const,
                }
              : buildRunningStepForTool(callId, toolName, args);

          sendJson(ws, { type: 'tool_start', step: runningStep });

          const outcome =
            toolName === 'search_web_info'
              ? await executeLiveWebSearchTool(args)
              : await executeOrchestrationToolCall(toolName, args, {
                  activeServices,
                  accessToken,
                  workspaceConnected: workspaceConnected || Boolean(accessToken),
                });

          if (isClosed) return;

          for (const card of outcome.cards) {
            sendJson(ws, { type: 'action_card', card });
          }
          for (const notice of outcome.pausedNotices) {
            sendJson(ws, { type: 'paused_service', notice });
          }
          if (outcome.citations.length > 0) {
            sendJson(ws, { type: 'citations', citations: outcome.citations });
          }
          if (outcome.groundingNotice) {
            sendJson(ws, { type: 'grounding_notice', message: outcome.groundingNotice });
          }
          if (outcome.touchedServices.length > 0) {
            sendJson(ws, { type: 'services_touched', serviceIds: outcome.touchedServices });
          }

          sendJson(ws, {
            type: 'tool_done',
            stepId: callId,
            status: outcome.stepStatus,
            detail: outcome.stepDetail,
          });

          // Send function response back to Gemini Live (never include `scheduling`)
          if (liveSession && !isClosed) {
            try {
              liveSession.sendToolResponse({
                functionResponses: [
                  {
                    id: callId,
                    name: toolName,
                    response: { output: outcome.toolResultPayload },
                  },
                ],
              });
            } catch {
              // Ignore if session closed mid-tool
            }
          }
        })
      );
    }
  };

  const startLiveSession = async (msg: ClientStartMessage) => {
    if (isConnecting || liveSession || isClosed) return;
    isConnecting = true;

    activeServices = sanitizeServiceIds(msg.activeServices);
    workspaceConnected = Boolean(msg.workspaceConnected);
    accessToken =
      typeof msg.accessToken === 'string' && msg.accessToken.trim().length > 10
        ? msg.accessToken.trim()
        : null;
    userDisplayName =
      typeof msg.userDisplayName === 'string' ? msg.userDisplayName.trim() : undefined;
    recentHistory = Array.isArray(msg.recentHistory)
      ? msg.recentHistory
          .filter(
            (h): h is { role: 'user' | 'assistant'; text: string } =>
              Boolean(
                h &&
                  (h.role === 'user' || h.role === 'assistant') &&
                  typeof h.text === 'string'
              )
          )
          .slice(-6)
      : [];

    savedRoutines = sanitizeSavedRoutines(msg.savedRoutines);
    sessionContextSummary =
      typeof msg.sessionContextSummary === 'string' && msg.sessionContextSummary.trim()
        ? msg.sessionContextSummary.trim().slice(0, 600)
        : undefined;

    const voiceName = resolveVoiceName(msg.voiceName);
    const systemInstruction = buildLiveManagerSystemInstruction({
      activeServices,
      workspaceConnected: workspaceConnected || Boolean(accessToken),
      userDisplayName,
      currentDateIso: new Date().toISOString(),
      recentHistory,
      savedRoutines,
      sessionContextSummary,
    });

    try {
      const liveAi = getGeminiLiveClient();
      const session = await liveAi.live.connect({
        model: LIVE_VOICE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          systemInstruction,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          tools: [
            {
              functionDeclarations: convertOrchestrationToolsToLiveDeclarations(),
            },
          ],
        },
        callbacks: {
          onopen: () => {
            if (!isClosed) {
              resetIdleTimer();
              sendJson(ws, {
                type: 'ready',
                voiceName,
                model: LIVE_VOICE_MODEL,
              });
            }
          },
          onmessage: (serverMsg) => {
            handleServerMessage(serverMsg);
          },
          onerror: (errEvent) => {
            if (isClosed) return;
            const errMessage =
              (errEvent as { message?: string; error?: unknown })?.error ??
              (errEvent as { message?: string })?.message ??
              'Live voice stream error';
            const classified = classifyLiveError(errMessage);
            sendJson(ws, {
              type: 'error',
              code: classified.code,
              message: classified.message,
              fallbackToStandard: classified.shouldFallbackToStandard,
            });
            cleanup();
          },
          onclose: (closeEvent) => {
            if (isClosed) return;
            const code = closeEvent?.code;
            const reason = closeEvent?.reason || '';
            // Code 1000 is normal graceful closure; anything else reports cleanly
            if (code && code !== 1000) {
              const classified = classifyLiveError(reason, code, reason);
              sendJson(ws, {
                type: 'error',
                code: classified.code,
                message: classified.message,
                fallbackToStandard: classified.shouldFallbackToStandard,
              });
            }
            cleanup();
          },
        },
      });

      if (isClosed) {
        try {
          session.close();
        } catch {
          // Ignore
        }
        return;
      }

      liveSession = session;
      isConnecting = false;
      resetIdleTimer();
    } catch (err) {
      isConnecting = false;
      if (!isClosed) {
        const classified = classifyLiveError(err);
        sendJson(ws, {
          type: 'error',
          code: classified.code,
          message: classified.message,
          fallbackToStandard: classified.shouldFallbackToStandard,
        });
        cleanup();
      }
    }
  };

  ws.on('message', (raw) => {
    if (isClosed) return;
    let parsed: ClientLiveMessage;
    try {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      parsed = JSON.parse(text) as ClientLiveMessage;
    } catch {
      return;
    }

    if (!parsed || typeof parsed !== 'object') return;

    if (parsed.type === 'start') {
      void startLiveSession(parsed);
    } else if (parsed.type === 'audio') {
      if (parsed.hasSpeech) {
        resetIdleTimer();
      }
      if (liveSession && typeof parsed.data === 'string' && parsed.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            audio: {
              data: parsed.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch {
          // Ignore transient send failure while closing
        }
      }
    } else if (parsed.type === 'context_update') {
      resetIdleTimer();
      if (Array.isArray(parsed.activeServices)) {
        activeServices = sanitizeServiceIds(parsed.activeServices);
      }
      if (typeof parsed.workspaceConnected === 'boolean') {
        workspaceConnected = parsed.workspaceConnected;
      }
      if (parsed.accessToken !== undefined) {
        accessToken =
          typeof parsed.accessToken === 'string' && parsed.accessToken.trim().length > 10
            ? parsed.accessToken.trim()
            : null;
      }

      if (Array.isArray(parsed.savedRoutines)) {
        savedRoutines = sanitizeSavedRoutines(parsed.savedRoutines);
      }
      if (parsed.sessionContextSummary !== undefined) {
        sessionContextSummary =
          typeof parsed.sessionContextSummary === 'string' && parsed.sessionContextSummary.trim()
            ? parsed.sessionContextSummary.trim().slice(0, 600)
            : undefined;
      }

      // Dynamically update system instructions mid-session when supported by the SDK
      if (liveSession) {
        const updatedInstruction = buildLiveManagerSystemInstruction({
          activeServices,
          workspaceConnected: workspaceConnected || Boolean(accessToken),
          userDisplayName,
          currentDateIso: new Date().toISOString(),
          recentHistory,
          savedRoutines,
          sessionContextSummary,
        });
        const maybeContextSession = liveSession as Session & {
          sendContextUpdate?: (params: { systemInstruction: string }) => void;
        };
        if (typeof maybeContextSession.sendContextUpdate === 'function') {
          try {
            maybeContextSession.sendContextUpdate({
              systemInstruction: updatedInstruction,
            });
          } catch {
            // Keep running smoothly using updated server-side tool guardrails
          }
        }
      }
    } else if (parsed.type === 'end') {
      cleanup('Ended by user');
    }
  });

  ws.on('close', () => {
    cleanup();
  });

  ws.on('error', () => {
    cleanup();
  });
}
