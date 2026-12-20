import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import type { GroundingCitation } from './src/types/chat';
import type { GoogleServiceId } from './src/types/workspace';
import { getGeminiClient } from './server/geminiClient';
import { buildManagerSystemInstruction } from './server/managerPrompt';
import {
  mapGeminiError,
  validateChatRequest,
  type ValidatedChatRequest,
} from './server/chatValidation';
import {
  buildOrchestrationTools,
  buildRunningStepForTool,
  extractSearchCitationsFromSteps,
  getFunctionOnlyTools,
  isQuotaRateLimitError,
  parseStreamedFunctionArguments,
} from './server/orchestrationTools';
import { executeOrchestrationToolCall } from './server/workspaceExecutor';
import { attachLiveVoiceWebSocket } from './server/liveSessionHandler';
import { isAllowedWsOrigin } from './server/liveTools';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MANAGER_MODEL = 'gemini-helium';
const SESSION_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_SESSIONS = 500;
const MAX_TOOL_ROUNDS = 4;
const GROUNDING_COOLDOWN_MS = 5 * 60 * 1000; // 5 min cooldown after 429 on Search grounding
let searchGroundingCooldownUntil = 0;

interface StoredSession {
  lastInteractionId: string;
  updatedAt: number;
}

const sessionStore = new Map<string, StoredSession>();

function pruneSessions(): void {
  const now = Date.now();
  for (const [id, entry] of sessionStore.entries()) {
    if (now - entry.updatedAt > SESSION_TTL_MS) {
      sessionStore.delete(id);
    }
  }
  while (sessionStore.size > MAX_SESSIONS) {
    const oldestKey = sessionStore.keys().next().value;
    if (!oldestKey) break;
    sessionStore.delete(oldestKey);
  }
}

function writeSseEvent(res: Response, payload: Record<string, unknown>): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 10 ? token : null;
}

function buildCurrentUserContentBlocks(reqData: ValidatedChatRequest) {
  const blocks: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  for (const img of reqData.images) {
    blocks.push({
      type: 'image',
      mime_type: img.mimeType,
      data: img.data,
    });
  }

  const effectiveText =
    reqData.message ||
    (reqData.images.length > 1
      ? 'Analyze these attached images and orchestrate concrete next steps across my enabled Google services.'
      : 'Analyze this attached image and orchestrate concrete next steps across my enabled Google services.');

  blocks.push({
    type: 'text',
    text: effectiveText,
  });

  return blocks;
}

function buildStatelessReplayInput(reqData: ValidatedChatRequest) {
  const turns: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  for (const h of reqData.history) {
    if (h.role === 'user') {
      turns.push({
        type: 'user_input',
        content: [{ type: 'text', text: h.text }],
      });
    } else {
      turns.push({
        type: 'model_output',
        content: [{ type: 'text', text: h.text }],
      });
    }
  }

  turns.push({
    type: 'user_input',
    content: buildCurrentUserContentBlocks(reqData),
  });

  return turns;
}

function extractThoughtSummaryFromSteps(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const chunks: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typed = step as {
      type?: string;
      summary?: Array<{ type?: string; text?: string }>;
    };
    if (typed.type === 'thought' && Array.isArray(typed.summary)) {
      const text = typed.summary
        .filter((part) => part && part.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text as string)
        .join('');
      if (text.trim()) {
        chunks.push(text.trim());
      }
    }
  }
  return chunks.join('\n\n');
}

function extractOutputTextFromSteps(steps: unknown): string {
  if (!Array.isArray(steps)) return '';
  const chunks: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typed = step as {
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    };
    if (typed.type === 'model_output' && Array.isArray(typed.content)) {
      for (const part of typed.content) {
        if (part && part.type === 'text' && typeof part.text === 'string') {
          chunks.push(part.text);
        }
      }
    }
  }
  return chunks.join('');
}

interface ExtractedFunctionCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

function extractFunctionCallsFromSteps(steps: unknown): ExtractedFunctionCall[] {
  if (!Array.isArray(steps)) return [];
  const calls: ExtractedFunctionCall[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typed = step as {
      type?: string;
      id?: string;
      name?: string;
      arguments?: unknown;
    };
    if (typed.type === 'function_call' && typeof typed.id === 'string' && typeof typed.name === 'string') {
      const parsedArgs =
        typed.arguments && typeof typed.arguments === 'object'
          ? (typed.arguments as Record<string, unknown>)
          : {};
      calls.push({
        id: typed.id,
        name: typed.name,
        arguments: parsedArgs,
      });
    }
  }
  return calls;
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '24mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'google-services-manager' });
  });

  app.post('/api/manager/chat', async (req: Request, res: Response) => {
    const validation = validateChatRequest(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error, code: 'INVALID_REQUEST' });
      return;
    }

    const data = validation.value;
    const accessToken = extractBearerToken(req);
    pruneSessions();

    if (data.resetSession) {
      sessionStore.delete(data.sessionId);
    }

    // Set SSE streaming headers
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientAborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientAborted = true;
      }
    });

    try {
      const ai = getGeminiClient();
      const fullTools = buildOrchestrationTools();
      const functionOnlyTools = getFunctionOnlyTools(fullTools);
      const isSearchCoolingDown = Date.now() < searchGroundingCooldownUntil;
      let activeTools = isSearchCoolingDown ? functionOnlyTools : fullTools;
      let searchFallbackTriggered = isSearchCoolingDown;
      if (isSearchCoolingDown && !clientAborted) {
        writeSseEvent(res, {
          type: 'grounding_notice',
          message:
            'Live Search grounding temporarily rate-limited — answered using Workspace tools',
        });
      }

      const systemInstruction = buildManagerSystemInstruction({
        activeServices: data.activeServices,
        focusedServices: data.focusedServices,
        workspaceConnected: data.workspaceConnected || Boolean(accessToken),
        userDisplayName: data.userDisplayName,
        hasImages: data.images.length > 0,
        highThinking: data.highThinking,
        currentDateIso: new Date().toISOString(),
        savedRoutines: data.savedRoutines,
        sessionContextSummary: data.sessionContextSummary,
      });

      const generationConfig = data.highThinking
        ? ({
            thinking_level: 'high',
            thinking_summaries: 'auto',
          } as const)
        : ({
            thinking_level: 'minimal',
            thinking_summaries: 'none',
          } as const);

      const stored = !data.resetSession ? sessionStore.get(data.sessionId) : undefined;

      let currentInteractionId = stored?.lastInteractionId || '';
      let emittedThinkingStart = false;
      let streamedThoughtChars = 0;
      let streamedTextChars = 0;
      const emittedCitations = new Map<string, GroundingCitation>();
      const touchedServicesSet = new Set<GoogleServiceId>();

      if (data.highThinking) {
        emittedThinkingStart = true;
        writeSseEvent(res, { type: 'thinking_start' });
      }

      const emitNewCitations = (incoming: GroundingCitation[]) => {
        const fresh: GroundingCitation[] = [];
        for (const c of incoming) {
          if (!emittedCitations.has(c.url)) {
            emittedCitations.set(c.url, c);
            fresh.push(c);
          }
        }
        if (fresh.length > 0) {
          writeSseEvent(res, { type: 'citations', citations: fresh });
        }
      };

      const executeStreamingRequest = async (
        inputPayload: unknown,
        previousId: string | undefined,
        toolsToUse: typeof activeTools
      ): Promise<{
        interactionId: string;
        steps: unknown[];
        functionCalls: ExtractedFunctionCall[];
        roundTextChars: number;
      }> => {
        const requestParams: Record<string, unknown> = {
          model: MANAGER_MODEL,
          input: inputPayload,
          system_instruction: systemInstruction,
          generation_config: generationConfig,
          tools: toolsToUse,
          stream: true,
        };
        if (previousId) {
          requestParams.previous_interaction_id = previousId;
        }

        const stream = await ai.interactions.create(
          requestParams as unknown as Parameters<typeof ai.interactions.create>[0]
        );

        let turnInteractionId = previousId || '';
        let completedSteps: unknown[] = [];
        let roundTextChars = 0;
        let roundThoughtChars = 0;
        let activeSearchStepId: string | null = null;
        const pendingFnByIndex = new Map<
          number,
          { id: string; name: string; initialArgs: unknown; chunks: string[] }
        >();
        const streamedFunctionCalls: ExtractedFunctionCall[] = [];

        try {
          for await (const event of stream as AsyncIterable<{
            event_type?: string;
            index?: number;
            interaction?: { id?: string; steps?: unknown[] };
            step?: { type?: string; id?: string; name?: string; arguments?: unknown };
            delta?: {
              type?: string;
              text?: string;
              arguments?: string;
              content?: { type?: string; text?: string };
            };
            error?: { message?: string };
          }>) {
            if (clientAborted || res.writableEnded || res.destroyed) {
              break;
            }

            if (event.event_type === 'interaction.created') {
              if (event.interaction?.id) {
                turnInteractionId = event.interaction.id;
              }
            } else if (event.event_type === 'step.start') {
              const stepType = event.step?.type;
              if (stepType === 'thought' && !emittedThinkingStart) {
                emittedThinkingStart = true;
                writeSseEvent(res, { type: 'thinking_start' });
              } else if (
                stepType === 'function_call' &&
                typeof event.index === 'number' &&
                typeof event.step?.id === 'string' &&
                typeof event.step?.name === 'string'
              ) {
                pendingFnByIndex.set(event.index, {
                  id: event.step.id,
                  name: event.step.name,
                  initialArgs: event.step.arguments,
                  chunks: [],
                });
              } else if (stepType === 'google_search_call' && !activeSearchStepId) {
                activeSearchStepId = `gsearch_${Date.now().toString(36)}`;
                writeSseEvent(res, {
                  type: 'tool_start',
                  step: {
                    id: activeSearchStepId,
                    serviceId: 'search',
                    label: 'Searching Google...',
                    completedLabel: 'Searched Google',
                    status: 'running',
                  },
                });
              } else if (stepType === 'google_search_result' && activeSearchStepId) {
                writeSseEvent(res, {
                  type: 'tool_done',
                  stepId: activeSearchStepId,
                  status: 'completed',
                  detail: 'Web sources grounded',
                });
                activeSearchStepId = null;
              }
            } else if (event.event_type === 'step.delta') {
              const delta = event.delta;
              if (
                delta?.type === 'arguments_delta' &&
                typeof event.index === 'number' &&
                typeof delta.arguments === 'string'
              ) {
                const pending = pendingFnByIndex.get(event.index);
                if (pending) {
                  pending.chunks.push(delta.arguments);
                }
              } else if (delta?.type === 'thought_summary') {
                if (!emittedThinkingStart) {
                  emittedThinkingStart = true;
                  writeSseEvent(res, { type: 'thinking_start' });
                }
                const thoughtText =
                  delta.content?.type === 'text' && typeof delta.content.text === 'string'
                    ? delta.content.text
                    : '';
                if (thoughtText) {
                  roundThoughtChars += thoughtText.length;
                  streamedThoughtChars += thoughtText.length;
                  writeSseEvent(res, { type: 'thought_delta', text: thoughtText });
                }
              } else if (delta?.type === 'text' && typeof delta.text === 'string' && delta.text) {
                roundTextChars += delta.text.length;
                streamedTextChars += delta.text.length;
                writeSseEvent(res, { type: 'text_delta', text: delta.text });
              }
            } else if (event.event_type === 'step.stop') {
              if (typeof event.index === 'number' && pendingFnByIndex.has(event.index)) {
                const pending = pendingFnByIndex.get(event.index)!;
                pendingFnByIndex.delete(event.index);
                streamedFunctionCalls.push({
                  id: pending.id,
                  name: pending.name,
                  arguments: parseStreamedFunctionArguments(pending.initialArgs, pending.chunks),
                });
              }
            } else if (event.event_type === 'interaction.completed') {
              if (event.interaction?.id) {
                turnInteractionId = event.interaction.id;
              }
              if (Array.isArray(event.interaction?.steps)) {
                completedSteps = event.interaction.steps;
              }

              if (activeSearchStepId) {
                writeSseEvent(res, {
                  type: 'tool_done',
                  stepId: activeSearchStepId,
                  status: 'completed',
                  detail: 'Web sources grounded',
                });
                activeSearchStepId = null;
              }

              if (roundThoughtChars === 0 && data.highThinking) {
                const finalThought = extractThoughtSummaryFromSteps(completedSteps);
                if (finalThought) {
                  roundThoughtChars += finalThought.length;
                  streamedThoughtChars += finalThought.length;
                  writeSseEvent(res, { type: 'thought_delta', text: finalThought });
                }
              }

              const searchCitations = extractSearchCitationsFromSteps(completedSteps);
              emitNewCitations(searchCitations);
            } else if (event.event_type === 'error') {
              throw new Error(event.error?.message || 'Gemini stream error');
            }
          }
        } catch (streamErr) {
          if (activeSearchStepId && !clientAborted) {
            writeSseEvent(res, {
              type: 'tool_done',
              stepId: activeSearchStepId,
              status: isQuotaRateLimitError(streamErr) ? 'completed' : 'error',
              detail: isQuotaRateLimitError(streamErr)
                ? 'Switched to Workspace tools'
                : 'Search unavailable',
            });
            activeSearchStepId = null;
          }
          throw streamErr;
        }

        // Flush any unclosed pending function calls and merge with completedSteps fallback
        for (const pending of pendingFnByIndex.values()) {
          streamedFunctionCalls.push({
            id: pending.id,
            name: pending.name,
            arguments: parseStreamedFunctionArguments(pending.initialArgs, pending.chunks),
          });
        }
        const finalFunctionCalls =
          streamedFunctionCalls.length > 0
            ? streamedFunctionCalls
            : extractFunctionCallsFromSteps(completedSteps);

        return {
          interactionId: turnInteractionId,
          steps: completedSteps,
          functionCalls: finalFunctionCalls,
          roundTextChars,
        };
      };

      const runStreamingTurn = async (
        inputPayload: unknown,
        previousId?: string
      ): Promise<{
        interactionId: string;
        steps: unknown[];
        functionCalls: ExtractedFunctionCall[];
        roundTextChars: number;
      }> => {
        try {
          return await executeStreamingRequest(inputPayload, previousId, activeTools);
        } catch (err) {
          // If built-in Google Search grounding triggers a 429 quota/rate-limit error,
          // cache a short cooldown and automatically retry cleanly with Workspace tools only.
          if (!searchFallbackTriggered && isQuotaRateLimitError(err)) {
            searchFallbackTriggered = true;
            searchGroundingCooldownUntil = Date.now() + GROUNDING_COOLDOWN_MS;
            activeTools = functionOnlyTools;
            if (!clientAborted) {
              writeSseEvent(res, {
                type: 'grounding_notice',
                message:
                  'Live Search grounding temporarily rate-limited — answered using Workspace tools',
              });
            }
            return await executeStreamingRequest(inputPayload, previousId, activeTools);
          }
          throw err;
        }
      };

      // Initial turn (with stateless fallback if stored previous_interaction_id expired)
      let turnResult: {
        interactionId: string;
        steps: unknown[];
        functionCalls: ExtractedFunctionCall[];
        roundTextChars: number;
      };
      try {
        if (currentInteractionId) {
          turnResult = await runStreamingTurn(
            buildCurrentUserContentBlocks(data),
            currentInteractionId
          );
        } else {
          const initialInput =
            data.history.length > 0
              ? buildStatelessReplayInput(data)
              : buildCurrentUserContentBlocks(data);
          turnResult = await runStreamingTurn(initialInput, undefined);
        }
      } catch (initialErr) {
        const status = (initialErr as { status?: number } | null)?.status;
        if (currentInteractionId && (status === 400 || status === 404)) {
          sessionStore.delete(data.sessionId);
          currentInteractionId = '';
          const replayInput =
            data.history.length > 0
              ? buildStatelessReplayInput(data)
              : buildCurrentUserContentBlocks(data);
          turnResult = await runStreamingTurn(replayInput, undefined);
        } else {
          throw initialErr;
        }
      }

      currentInteractionId = turnResult.interactionId;

      // Multi-service tool orchestration continuation loop
      for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
        if (clientAborted || res.writableEnded || res.destroyed) break;
        const functionCalls = turnResult.functionCalls;
        if (functionCalls.length === 0) break;

        // Emit running pills immediately for all parallel tool calls
        for (const call of functionCalls) {
          const runningStep = buildRunningStepForTool(call.id, call.name, call.arguments);
          writeSseEvent(res, { type: 'tool_start', step: runningStep });
        }

        // Execute all tool calls in parallel while streaming cards & completion pills as each finishes
        const resultSteps = await Promise.all(
          functionCalls.map(async (call) => {
            const outcome = await executeOrchestrationToolCall(call.name, call.arguments, {
              activeServices: data.activeServices,
              accessToken,
              workspaceConnected: data.workspaceConnected || Boolean(accessToken),
            });

            if (!clientAborted && !res.writableEnded && !res.destroyed) {
              for (const card of outcome.cards) {
                writeSseEvent(res, { type: 'action_card', card });
              }
              for (const notice of outcome.pausedNotices) {
                writeSseEvent(res, { type: 'paused_service', notice });
              }
              if (outcome.citations.length > 0) {
                emitNewCitations(outcome.citations);
              }
              if (outcome.groundingNotice && !searchFallbackTriggered) {
                writeSseEvent(res, {
                  type: 'grounding_notice',
                  message: outcome.groundingNotice,
                });
              }
              for (const svc of outcome.touchedServices) {
                touchedServicesSet.add(svc);
              }
              writeSseEvent(res, {
                type: 'tool_done',
                stepId: call.id,
                status: outcome.stepStatus,
                detail: outcome.stepDetail,
              });
            }

            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify(outcome.toolResultPayload),
            };
          })
        );

        if (clientAborted || res.writableEnded || res.destroyed) break;

        // Continue the interaction with tool results
        turnResult = await runStreamingTurn(resultSteps, currentInteractionId);
        currentInteractionId = turnResult.interactionId;
      }

      // Fallback text extraction if final turn emitted text only inside completed steps
      if (!clientAborted && streamedTextChars === 0) {
        const fallbackText = extractOutputTextFromSteps(turnResult.steps);
        if (fallbackText) {
          streamedTextChars += fallbackText.length;
          writeSseEvent(res, { type: 'text_delta', text: fallbackText });
        }
      }

      if (!clientAborted && touchedServicesSet.size > 0) {
        writeSseEvent(res, {
          type: 'services_touched',
          serviceIds: Array.from(touchedServicesSet),
        });
      }

      if (!clientAborted && currentInteractionId) {
        sessionStore.set(data.sessionId, {
          lastInteractionId: currentInteractionId,
          updatedAt: Date.now(),
        });
      }

      if (!clientAborted) {
        writeSseEvent(res, {
          type: 'done',
          thinkingMode: data.highThinking ? 'high' : 'fast',
          hasThoughtSummary: streamedThoughtChars > 0,
        });
      }
    } catch (error) {
      if (!clientAborted) {
        const mapped = mapGeminiError(error);
        writeSseEvent(res, {
          type: 'error',
          code: mapped.code,
          message: mapped.message,
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

  liveWss.on('connection', (ws) => {
    attachLiveVoiceWebSocket(ws);
  });

  httpServer.on('upgrade', (request, socket, head) => {
    let pathname = '';
    try {
      const parsed = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      pathname = parsed.pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/api/live') {
      return;
    }

    const origin = request.headers.origin;
    const host = (request.headers['x-forwarded-host'] as string | undefined) || request.headers.host;
    if (!isAllowedWsOrigin(origin, host)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    liveWss.handleUpgrade(request, socket, head, (ws) => {
      liveWss.emit('connection', ws, request);
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Google Services Manager server running at http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Google Services Manager server:', err);
  process.exit(1);
});
