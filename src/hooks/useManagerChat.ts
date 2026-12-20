import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServices } from '../context/ServicesContext';
import { streamManagerChat } from '../services/managerChatApi';
import type {
  ActivitySource,
  ChatImageAttachment,
  ChatMessage,
  ChatSessionRecord,
  SmartRoutine,
} from '../types/chat';
import type { VoiceTurnSyncUpdate } from '../types/voice';
import type { GoogleServiceId } from '../types/workspace';
import { createChatSessionId } from '../utils/chatStreamParser';
import {
  buildRoutineExecutionPlan,
  buildSessionContextSnapshot,
  generateSessionTitle,
  matchRoutineFromUserText,
  safeWriteStorageJson,
  sanitizeSessionsForStorage,
} from '../utils/workspaceContext';
import type { RecordActionInput } from './useActivityHistory';

const SESSIONS_STORAGE_KEY = 'gsm_chat_sessions_v1';
const ACTIVE_SESSION_STORAGE_KEY = 'gsm_active_session_id_v1';

function createEmptySessionRecord(id?: string): ChatSessionRecord {
  const nowIso = new Date().toISOString();
  return {
    id: id || createChatSessionId(),
    title: 'New Session',
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [],
    pinnedServices: [],
    isCustomTitle: false,
  };
}

function loadInitialSessions(): {
  sessions: ChatSessionRecord[];
  activeSessionId: string;
} {
  if (typeof window === 'undefined') {
    const initial = createEmptySessionRecord();
    return { sessions: [initial], activeSessionId: initial.id };
  }
  try {
    const raw = window.localStorage.getItem(SESSIONS_STORAGE_KEY);
    const savedActiveId = window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter(
          (item): item is ChatSessionRecord =>
            Boolean(
              item &&
                typeof item === 'object' &&
                typeof item.id === 'string' &&
                Array.isArray(item.messages)
            )
        );
        if (valid.length > 0) {
          const activeId =
            savedActiveId && valid.some((s) => s.id === savedActiveId)
              ? savedActiveId
              : valid[0].id;
          return { sessions: valid, activeSessionId: activeId };
        }
      }
    }
  } catch {
    // Fall back to fresh session cleanly
  }

  const initial = createEmptySessionRecord();
  return { sessions: [initial], activeSessionId: initial.id };
}

interface UseManagerChatOptions {
  highThinkingEnabled: boolean;
  routines?: SmartRoutine[];
  pinnedServices?: GoogleServiceId[];
  onRoutineTriggered?: (routine: SmartRoutine, skippedServices: GoogleServiceId[]) => void;
  onChatActivity?: (title: string, detail: string, serviceIds?: GoogleServiceId[]) => void;
  onRecordAction?: (input: RecordActionInput) => void;
}

export interface SendMessageOptions {
  source?: ActivitySource;
  routineName?: string;
  displayUserText?: string;
  skipAutoRoutineMatch?: boolean;
}

export function useManagerChat({
  highThinkingEnabled,
  routines = [],
  pinnedServices = [],
  onRoutineTriggered,
  onChatActivity,
  onRecordAction,
}: UseManagerChatOptions) {
  const {
    services,
    enabledServiceIds,
    isWorkspaceConnected,
    accessToken,
    user,
    refreshServiceSummary,
  } = useServices();

  const initialStore = useMemo(() => loadInitialSessions(), []);
  const [sessions, setSessions] = useState<ChatSessionRecord[]>(initialStore.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialStore.activeSessionId);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [activeRoutineName, setActiveRoutineName] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const sessionsRef = useRef<ChatSessionRecord[]>(sessions);
  sessionsRef.current = sessions;
  const activeSessionIdRef = useRef<string>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const routinesRef = useRef<SmartRoutine[]>(routines);
  routinesRef.current = routines;

  const activeSession = useMemo<ChatSessionRecord>(() => {
    return (
      sessions.find((s) => s.id === activeSessionId) ??
      sessions[0] ??
      createEmptySessionRecord(activeSessionId)
    );
  }, [sessions, activeSessionId]);

  const messages = activeSession.messages;
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  const activeServicesList = useMemo<GoogleServiceId[]>(() => {
    return services.filter((s) => enabledServiceIds.includes(s.id)).map((s) => s.id);
  }, [services, enabledServiceIds]);

  const sessionContextSnapshot = useMemo(
    () =>
      buildSessionContextSnapshot(
        messages,
        pinnedServices.length > 0 ? pinnedServices : activeSession.pinnedServices
      ),
    [messages, pinnedServices, activeSession.pinnedServices]
  );
  const sessionContextRef = useRef(sessionContextSnapshot);
  sessionContextRef.current = sessionContextSnapshot;

  // Persist sessions safely in localStorage whenever sessions or activeSessionId change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sanitized = sanitizeSessionsForStorage(sessions, 25);
    safeWriteStorageJson(window.localStorage, SESSIONS_STORAGE_KEY, sanitized, [
      (list) => sanitizeSessionsForStorage(list, 12),
      (list) => sanitizeSessionsForStorage(list, 5),
      (list) => list.slice(0, 2).map((s) => ({ ...s, messages: s.messages.slice(-20) })),
    ]);
    try {
      window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, activeSessionId);
    } catch {
      // Ignore quota restriction on tiny key
    }
  }, [sessions, activeSessionId]);

  // Helper to update messages for a specific session ID (auto-titling on first user message)
  const updateSessionMessages = useCallback(
    (
      targetId: string,
      updater: (prevMessages: ChatMessage[], session: ChatSessionRecord) => ChatMessage[],
      extraMeta?: { pinnedServices?: GoogleServiceId[] }
    ) => {
      const nowIso = new Date().toISOString();
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === targetId);
        const list = exists ? prev : [createEmptySessionRecord(targetId), ...prev];

        return list.map((sess) => {
          if (sess.id !== targetId) return sess;
          const nextMessages = updater(sess.messages, sess);
          let nextTitle = sess.title;
          if (!sess.isCustomTitle && (sess.title === 'New Session' || !sess.title.trim())) {
            const firstUser = nextMessages.find(
              (m) => m.role === 'user' && m.content.trim().length > 0
            );
            if (firstUser) {
              nextTitle = generateSessionTitle(firstUser.content);
            }
          }
          return {
            ...sess,
            title: nextTitle,
            messages: nextMessages,
            updatedAt: nowIso,
            pinnedServices: extraMeta?.pinnedServices ?? sess.pinnedServices,
          };
        });
      });
    },
    []
  );

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setActiveRoutineName(null);
    const currentId = activeSessionIdRef.current;
    updateSessionMessages(currentId, (prev) =>
      prev.map((msg) =>
        msg.isStreaming
          ? {
              ...msg,
              isStreaming: false,
              isThinking: false,
              wasStopped: true,
              orchestrationSteps: (msg.orchestrationSteps ?? []).map((s) =>
                s.status === 'running' ? { ...s, status: 'error', detail: 'Stopped' } : s
              ),
            }
          : msg
      )
    );
  }, [updateSessionMessages]);

  const resetChat = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setActiveRoutineName(null);
    // Keep non-empty past sessions in Recent Sessions, and switch to a fresh thread
    const fresh = createEmptySessionRecord();
    setSessions((prev) => {
      const nonEmpty = prev.filter((s) => s.messages.length > 0);
      return [fresh, ...nonEmpty].slice(0, 25);
    });
    setActiveSessionId(fresh.id);
    return fresh.id;
  }, []);

  const selectSession = useCallback((targetSessionId: string) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
    if (sessionsRef.current.some((s) => s.id === targetSessionId)) {
      setActiveSessionId(targetSessionId);
      return true;
    }
    return false;
  }, []);

  const renameSession = useCallback((targetSessionId: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === targetSessionId
          ? { ...s, title: trimmed.slice(0, 60), isCustomTitle: true }
          : s
      )
    );
  }, []);

  const deleteSession = useCallback((targetSessionId: string) => {
    if (targetSessionId === activeSessionIdRef.current && abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== targetSessionId);
      if (remaining.length === 0) {
        const fresh = createEmptySessionRecord();
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (targetSessionId === activeSessionIdRef.current) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  }, []);

  const executeTurn = useCallback(
    async (params: {
      promptText: string;
      displayUserText?: string;
      attachments: ChatImageAttachment[];
      focusedServices: GoogleServiceId[];
      displayBaseMessages: ChatMessage[];
      historyMessages: ChatMessage[];
      targetSessionId: string;
      resetServerSession?: boolean;
      appendUserMessage: boolean;
      source: ActivitySource;
      routineName?: string;
    }): Promise<string | null> => {
      const trimmed = params.promptText.trim();
      const visibleUserText = (params.displayUserText ?? params.promptText).trim();
      if (!trimmed && params.attachments.length === 0) return null;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const nowIso = new Date().toISOString();
      const userMsgId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const assistantMsgId = `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const validFocused = params.focusedServices.filter((id) =>
        activeServicesList.includes(id)
      );

      const userMessage: ChatMessage = {
        id: userMsgId,
        role: 'user',
        content: visibleUserText,
        createdAt: nowIso,
        focusedServices: validFocused.length > 0 ? validFocused : undefined,
        attachments: params.attachments.length > 0 ? params.attachments : undefined,
      };

      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: nowIso,
        thinkingMode: highThinkingEnabled ? 'high' : 'fast',
        thoughtSummary: '',
        isThinking: highThinkingEnabled,
        isStreaming: true,
        orchestrationSteps: [],
        pausedServices: [],
        citations: [],
        actionCards: [],
      };

      const baseMessages = params.appendUserMessage
        ? [...params.displayBaseMessages, userMessage]
        : params.displayBaseMessages;

      updateSessionMessages(
        params.targetSessionId,
        () => [...baseMessages, assistantPlaceholder],
        { pinnedServices: validFocused }
      );
      setIsStreaming(true);
      setActiveRoutineName(params.routineName ?? null);

      // Compute clean session title for Activity Log attribution
      const existingSess = sessionsRef.current.find((s) => s.id === params.targetSessionId);
      const effectiveSessionTitle =
        existingSess && existingSess.title !== 'New Session'
          ? existingSess.title
          : params.routineName || generateSessionTitle(visibleUserText);

      const historyPayload = params.historyMessages
        .filter((m) => !m.error && m.content.trim().length > 0)
        .map((m) => ({ role: m.role, text: m.content }));

      const compactRoutines = routinesRef.current.slice(0, 12).map((r) => ({
        name: r.name,
        triggerPhrase: r.triggerPhrase,
        serviceIds: r.serviceIds,
        instructions: r.instructions,
      }));

      onChatActivity?.(
        params.routineName
          ? `Routine: ${params.routineName}`
          : highThinkingEnabled
            ? 'Manager High-Thinking Turn'
            : 'Manager Fast Turn',
        visibleUserText
          ? visibleUserText.length > 90
            ? `${visibleUserText.slice(0, 87)}...`
            : visibleUserText
          : `Analyzed ${params.attachments.length} attached image${
              params.attachments.length > 1 ? 's' : ''
            }`,
        validFocused.length > 0 ? validFocused : activeServicesList.slice(0, 4)
      );

      let receivedDoneOrError = false;
      let accumulatedAssistantText = '';

      try {
        await streamManagerChat(
          {
            sessionId: params.targetSessionId,
            message: trimmed,
            images: params.attachments,
            activeServices: activeServicesList,
            focusedServices: validFocused,
            workspaceConnected: isWorkspaceConnected,
            userDisplayName: user?.displayName ?? undefined,
            highThinking: highThinkingEnabled,
            resetSession: params.resetServerSession,
            history: historyPayload,
            accessToken,
            savedRoutines: compactRoutines,
            sessionContextSummary: sessionContextRef.current.compactSummary || undefined,
          },
          (event) => {
            if (event.type === 'thinking_start') {
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) => (m.id === assistantMsgId ? { ...m, isThinking: true } : m))
              );
            } else if (event.type === 'thought_delta') {
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        isThinking: true,
                        thoughtSummary: (m.thoughtSummary || '') + event.text,
                      }
                    : m
                )
              );
            } else if (event.type === 'tool_start') {
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        isThinking: false,
                        orchestrationSteps: [
                          ...(m.orchestrationSteps ?? []).filter((s) => s.id !== event.step.id),
                          event.step,
                        ],
                      }
                    : m
                )
              );
            } else if (event.type === 'tool_done') {
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        orchestrationSteps: (m.orchestrationSteps ?? []).map((s) =>
                          s.id === event.stepId
                            ? {
                                ...s,
                                status: event.status,
                                detail: event.detail ?? s.detail,
                              }
                            : s
                        ),
                      }
                    : m
                )
              );
            } else if (event.type === 'action_card') {
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        actionCards: [...(m.actionCards ?? []), event.card],
                      }
                    : m
                )
              );
              onRecordAction?.({
                serviceId: event.card.serviceId,
                actionLabel: event.card.title,
                status:
                  event.card.status === 'done' || event.card.status === 'found'
                    ? 'completed'
                    : event.card.status === 'pending'
                      ? 'pending'
                      : event.card.status === 'error'
                        ? 'error'
                        : 'draft',
                detail: event.card.subtitle || `Prepared ${event.card.serviceId} card`,
                url: event.card.deepLinkUrl,
                source: params.source,
                sessionId: params.targetSessionId,
                sessionTitle: effectiveSessionTitle,
                routineName: params.routineName,
              });
            } else if (event.type === 'paused_service') {
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) => {
                  if (m.id !== assistantMsgId) return m;
                  const existing = m.pausedServices ?? [];
                  if (existing.some((n) => n.serviceId === event.notice.serviceId)) {
                    return m;
                  }
                  return {
                    ...m,
                    pausedServices: [...existing, event.notice],
                  };
                })
              );
              onRecordAction?.({
                serviceId: event.notice.serviceId,
                actionLabel: `${event.notice.serviceName} Skipped (Paused)`,
                status: 'paused',
                detail: event.notice.reason,
                source: params.source,
                sessionId: params.targetSessionId,
                sessionTitle: effectiveSessionTitle,
                routineName: params.routineName,
              });
            } else if (event.type === 'citations') {
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) => {
                  if (m.id !== assistantMsgId) return m;
                  const existing = m.citations ?? [];
                  const seen = new Set(existing.map((c) => c.url));
                  const merged = [...existing];
                  for (const cit of event.citations) {
                    if (!seen.has(cit.url)) {
                      seen.add(cit.url);
                      merged.push(cit);
                    }
                  }
                  return { ...m, citations: merged };
                })
              );
            } else if (event.type === 'grounding_notice') {
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, groundingNotice: event.message }
                    : m
                )
              );
            } else if (event.type === 'services_touched') {
              if (isWorkspaceConnected) {
                for (const svcId of event.serviceIds) {
                  if (svcId !== 'maps' && svcId !== 'keep') {
                    void refreshServiceSummary(svcId);
                  }
                }
              }
            } else if (event.type === 'text_delta') {
              accumulatedAssistantText += event.text;
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        isThinking: false,
                        content: m.content + event.text,
                      }
                    : m
                )
              );
            } else if (event.type === 'done') {
              receivedDoneOrError = true;
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        isThinking: false,
                        isStreaming: false,
                        thinkingMode: event.thinkingMode,
                        thoughtSummary: event.hasThoughtSummary
                          ? m.thoughtSummary
                          : m.thoughtSummary?.trim() || '',
                        orchestrationSteps: (m.orchestrationSteps ?? []).map((s) =>
                          s.status === 'running' ? { ...s, status: 'completed' } : s
                        ),
                      }
                    : m
                )
              );
            } else if (event.type === 'error') {
              receivedDoneOrError = true;
              updateSessionMessages(params.targetSessionId, (prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        isThinking: false,
                        isStreaming: false,
                        error: {
                          code: event.code,
                          message: event.message,
                        },
                      }
                    : m
                )
              );
            }
          },
          controller.signal
        );

        if (!receivedDoneOrError && !controller.signal.aborted) {
          updateSessionMessages(params.targetSessionId, (prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, isThinking: false, isStreaming: false }
                : m
            )
          );
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || controller.signal.aborted) {
          updateSessionMessages(params.targetSessionId, (prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, isThinking: false, isStreaming: false, wasStopped: true }
                : m
            )
          );
        } else {
          const message =
            err instanceof Error && err.message
              ? err.message
              : 'Connection interrupted while streaming response.';
          updateSessionMessages(params.targetSessionId, (prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    isThinking: false,
                    isStreaming: false,
                    error: { code: 'NETWORK_ERROR', message },
                  }
                : m
            )
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
        setActiveRoutineName(null);
      }
      return accumulatedAssistantText.trim() || null;
    },
    [
      accessToken,
      activeServicesList,
      highThinkingEnabled,
      isWorkspaceConnected,
      onChatActivity,
      onRecordAction,
      refreshServiceSummary,
      updateSessionMessages,
      user?.displayName,
    ]
  );

  const sendMessage = useCallback(
    async (
      promptText: string,
      attachments: ChatImageAttachment[] = [],
      focusedServices: GoogleServiceId[] = [],
      options: SendMessageOptions = {}
    ): Promise<string | null> => {
      const current = messagesRef.current;
      const targetId = activeSessionIdRef.current;

      // Auto-trigger a saved Smart Routine if user typed or dictated its name/trigger phrase
      if (!options.skipAutoRoutineMatch && attachments.length === 0 && routinesRef.current.length > 0) {
        const matched = matchRoutineFromUserText(promptText, routinesRef.current);
        if (matched) {
          const plan = buildRoutineExecutionPlan(matched, activeServicesList);
          onRoutineTriggered?.(matched, plan.skippedServices);
          return executeTurn({
            promptText: plan.promptText,
            displayUserText: promptText.trim(),
            attachments: [],
            focusedServices: plan.runnableServices,
            displayBaseMessages: current,
            historyMessages: current,
            targetSessionId: targetId,
            resetServerSession: false,
            appendUserMessage: true,
            source: options.source ?? 'routine',
            routineName: matched.name,
          });
        }
      }

      return executeTurn({
        promptText,
        displayUserText: options.displayUserText,
        attachments,
        focusedServices,
        displayBaseMessages: current,
        historyMessages: current,
        targetSessionId: targetId,
        resetServerSession: false,
        appendUserMessage: true,
        source: options.source ?? 'chat',
        routineName: options.routineName,
      });
    },
    [activeServicesList, executeTurn, onRoutineTriggered]
  );

  const runRoutine = useCallback(
    async (routine: SmartRoutine): Promise<string | null> => {
      const plan = buildRoutineExecutionPlan(routine, activeServicesList);
      const current = messagesRef.current;
      const targetId = activeSessionIdRef.current;

      onRoutineTriggered?.(routine, plan.skippedServices);

      // Log skipped paused services cleanly so Activity Log captures them transparently
      if (plan.skippedServices.length > 0) {
        for (const skippedId of plan.skippedServices) {
          onRecordAction?.({
            serviceId: skippedId,
            actionLabel: `${routine.name}: Skipped paused service`,
            status: 'paused',
            detail: `Skipped while running "${routine.name}" because the service is paused in Connected Services.`,
            source: 'routine',
            sessionId: targetId,
            sessionTitle: routine.name,
            routineName: routine.name,
          });
        }
      }

      return executeTurn({
        promptText: plan.promptText,
        displayUserText: `Run routine: ${routine.name}`,
        attachments: [],
        focusedServices: plan.runnableServices,
        displayBaseMessages: current,
        historyMessages: current,
        targetSessionId: targetId,
        resetServerSession: false,
        appendUserMessage: true,
        source: 'routine',
        routineName: routine.name,
      });
    },
    [activeServicesList, executeTurn, onRecordAction, onRoutineTriggered]
  );

  /**
   * Upserts a live voice exchange (spoken user turn + Manager spoken reply, steps,
   * Action Cards, paused notices, and citations) directly into the active chat thread
   * so voice-to-text continuity is completely seamless.
   */
  const syncVoiceTurn = useCallback(
    (update: VoiceTurnSyncUpdate) => {
      const userId = `voice_usr_${update.turnKey}`;
      const assistantId = `voice_ast_${update.turnKey}`;
      const nowIso = new Date().toISOString();
      const targetId = activeSessionIdRef.current;

      updateSessionMessages(targetId, (prev) => {
        const next = [...prev];

        if (typeof update.userText === 'string' && update.userText.trim().length > 0) {
          const userIdx = next.findIndex((m) => m.id === userId);
          if (userIdx >= 0) {
            next[userIdx] = { ...next[userIdx], content: update.userText };
          } else {
            const astIdx = next.findIndex((m) => m.id === assistantId);
            const newUserMsg: ChatMessage = {
              id: userId,
              role: 'user',
              content: update.userText,
              createdAt: nowIso,
            };
            if (astIdx >= 0) {
              next.splice(astIdx, 0, newUserMsg);
            } else {
              next.push(newUserMsg);
            }
          }
        }

        const hasAssistantPayload =
          update.assistantText !== undefined ||
          update.isStreaming !== undefined ||
          update.stepStart !== undefined ||
          update.stepDone !== undefined ||
          update.actionCard !== undefined ||
          update.pausedNotice !== undefined ||
          (update.citations && update.citations.length > 0) ||
          update.groundingNotice !== undefined;

        if (hasAssistantPayload) {
          const astIdx = next.findIndex((m) => m.id === assistantId);
          const existing: ChatMessage =
            astIdx >= 0
              ? next[astIdx]
              : {
                  id: assistantId,
                  role: 'assistant',
                  content: '',
                  createdAt: nowIso,
                  thinkingMode: 'fast',
                  isStreaming: true,
                  orchestrationSteps: [],
                  pausedServices: [],
                  citations: [],
                  actionCards: [],
                };

          let updatedSteps = existing.orchestrationSteps ?? [];
          if (update.stepStart) {
            updatedSteps = [
              ...updatedSteps.filter((s) => s.id !== update.stepStart!.id),
              update.stepStart,
            ];
          }
          if (update.stepDone) {
            updatedSteps = updatedSteps.map((s) =>
              s.id === update.stepDone!.stepId
                ? {
                    ...s,
                    status: update.stepDone!.status,
                    detail: update.stepDone!.detail ?? s.detail,
                  }
                : s
            );
          }

          let updatedCards = existing.actionCards ?? [];
          if (update.actionCard && !updatedCards.some((c) => c.id === update.actionCard!.id)) {
            updatedCards = [...updatedCards, update.actionCard];
          }

          let updatedPaused = existing.pausedServices ?? [];
          if (
            update.pausedNotice &&
            !updatedPaused.some((p) => p.serviceId === update.pausedNotice!.serviceId)
          ) {
            updatedPaused = [...updatedPaused, update.pausedNotice];
          }

          let updatedCitations = existing.citations ?? [];
          if (update.citations && update.citations.length > 0) {
            const seen = new Set(updatedCitations.map((c) => c.url));
            const merged = [...updatedCitations];
            for (const cit of update.citations) {
              if (!seen.has(cit.url)) {
                seen.add(cit.url);
                merged.push(cit);
              }
            }
            updatedCitations = merged;
          }

          const updatedAssistant: ChatMessage = {
            ...existing,
            content: update.assistantText !== undefined ? update.assistantText : existing.content,
            isStreaming:
              update.isStreaming !== undefined ? update.isStreaming : existing.isStreaming,
            orchestrationSteps: updatedSteps,
            actionCards: updatedCards,
            pausedServices: updatedPaused,
            citations: updatedCitations,
            groundingNotice: update.groundingNotice ?? existing.groundingNotice,
          };

          if (astIdx >= 0) {
            next[astIdx] = updatedAssistant;
          } else {
            next.push(updatedAssistant);
          }
        }

        return next;
      });
    },
    [updateSessionMessages]
  );

  const regenerateMessage = useCallback(
    async (assistantMessageId: string) => {
      const current = messagesRef.current;
      const targetIndex = current.findIndex((m) => m.id === assistantMessageId);
      if (targetIndex <= 0) return;

      let userIndex = targetIndex - 1;
      while (userIndex >= 0 && current[userIndex].role !== 'user') {
        userIndex -= 1;
      }
      if (userIndex < 0) return;

      const userTurn = current[userIndex];
      const historyBeforeUser = current.slice(0, userIndex);
      const messagesUpToUser = current.slice(0, userIndex + 1);
      const currentSessId = activeSessionIdRef.current;

      await executeTurn({
        promptText: userTurn.content,
        attachments: (userTurn.attachments ?? []).filter((a) => Boolean(a.base64Data)),
        focusedServices: userTurn.focusedServices ?? [],
        displayBaseMessages: messagesUpToUser,
        historyMessages: historyBeforeUser,
        targetSessionId: currentSessId,
        resetServerSession: true,
        appendUserMessage: false,
        source: 'chat',
      });
    },
    [executeTurn]
  );

  return {
    sessionId: activeSessionId,
    activeSession,
    sessions,
    messages,
    isStreaming,
    activeRoutineName,
    sessionContextSnapshot,
    sendMessage,
    runRoutine,
    syncVoiceTurn,
    stopStreaming,
    regenerateMessage,
    resetChat,
    selectSession,
    renameSession,
    deleteSession,
  };
}
