import { useCallback, useMemo, useRef, useState } from 'react';
import { useServices } from '../context/ServicesContext';
import { streamManagerChat } from '../services/managerChatApi';
import type { ChatImageAttachment, ChatMessage } from '../types/chat';
import type { VoiceTurnSyncUpdate } from '../types/voice';
import type { GoogleServiceId } from '../types/workspace';
import { createChatSessionId } from '../utils/chatStreamParser';
import type { RecordActionInput } from './useActivityHistory';

interface UseManagerChatOptions {
  highThinkingEnabled: boolean;
  onChatActivity?: (title: string, detail: string, serviceIds?: GoogleServiceId[]) => void;
  onRecordAction?: (input: RecordActionInput) => void;
}

export function useManagerChat({
  highThinkingEnabled,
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

  const [sessionId, setSessionId] = useState<string>(() => createChatSessionId());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  const activeServicesList = useMemo<GoogleServiceId[]>(() => {
    return services.filter((s) => enabledServiceIds.includes(s.id)).map((s) => s.id);
  }, [services, enabledServiceIds]);

  const stopStreaming = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setMessages((prev) =>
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
  }, []);

  const resetChat = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setMessages([]);
    setSessionId(createChatSessionId());
  }, []);

  const executeTurn = useCallback(
    async (params: {
      promptText: string;
      attachments: ChatImageAttachment[];
      focusedServices: GoogleServiceId[];
      displayBaseMessages: ChatMessage[];
      historyMessages: ChatMessage[];
      targetSessionId: string;
      resetServerSession?: boolean;
      appendUserMessage: boolean;
    }): Promise<string | null> => {
      const trimmed = params.promptText.trim();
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
        content: trimmed,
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

      setMessages([...baseMessages, assistantPlaceholder]);
      setIsStreaming(true);

      const historyPayload = params.historyMessages
        .filter((m) => !m.error && m.content.trim().length > 0)
        .map((m) => ({ role: m.role, text: m.content }));

      onChatActivity?.(
        highThinkingEnabled ? 'Manager High-Thinking Turn' : 'Manager Fast Turn',
        trimmed
          ? trimmed.length > 90
            ? `${trimmed.slice(0, 87)}...`
            : trimmed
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
          },
          (event) => {
            if (event.type === 'thinking_start') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, isThinking: true } : m
                )
              );
            } else if (event.type === 'thought_delta') {
              setMessages((prev) =>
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
              setMessages((prev) =>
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
              setMessages((prev) =>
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
              setMessages((prev) =>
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
                    : event.card.status === 'error'
                      ? 'error'
                      : 'draft',
                detail: event.card.subtitle || `Prepared ${event.card.serviceId} card`,
                url: event.card.deepLinkUrl,
              });
            } else if (event.type === 'paused_service') {
              setMessages((prev) =>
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
                actionLabel: `${event.notice.serviceName} Paused`,
                status: 'paused',
                detail: event.notice.reason,
              });
            } else if (event.type === 'citations') {
              setMessages((prev) =>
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
              setMessages((prev) =>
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
              setMessages((prev) =>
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
              setMessages((prev) =>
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
              setMessages((prev) =>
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
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, isThinking: false, isStreaming: false }
                : m
            )
          );
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || controller.signal.aborted) {
          setMessages((prev) =>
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
          setMessages((prev) =>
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
      user?.displayName,
    ]
  );

  const sendMessage = useCallback(
    async (
      promptText: string,
      attachments: ChatImageAttachment[] = [],
      focusedServices: GoogleServiceId[] = []
    ): Promise<string | null> => {
      const current = messagesRef.current;
      return executeTurn({
        promptText,
        attachments,
        focusedServices,
        displayBaseMessages: current,
        historyMessages: current,
        targetSessionId: sessionId,
        resetServerSession: false,
        appendUserMessage: true,
      });
    },
    [executeTurn, sessionId]
  );

  /**
   * Upserts a live voice exchange (spoken user turn + Manager spoken reply, steps,
   * Action Cards, paused notices, and citations) directly into the active chat thread
   * so voice-to-text continuity is completely seamless.
   */
  const syncVoiceTurn = useCallback((update: VoiceTurnSyncUpdate) => {
    const userId = `voice_usr_${update.turnKey}`;
    const assistantId = `voice_ast_${update.turnKey}`;
    const nowIso = new Date().toISOString();

    setMessages((prev) => {
      const next = [...prev];

      // 1. Upsert spoken user turn when user transcript is present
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

      // 2. Upsert spoken assistant turn whenever Manager speaks or executes tools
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
  }, []);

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
      const freshSessionId = createChatSessionId();
      setSessionId(freshSessionId);

      await executeTurn({
        promptText: userTurn.content,
        attachments: userTurn.attachments ?? [],
        focusedServices: userTurn.focusedServices ?? [],
        displayBaseMessages: messagesUpToUser,
        historyMessages: historyBeforeUser,
        targetSessionId: freshSessionId,
        resetServerSession: true,
        appendUserMessage: false,
      });
    },
    [executeTurn]
  );

  return {
    sessionId,
    messages,
    isStreaming,
    sendMessage,
    syncVoiceTurn,
    stopStreaming,
    regenerateMessage,
    resetChat,
  };
}
