import { useCallback, useMemo, useRef, useState } from 'react';
import { useServices } from '../context/ServicesContext';
import { streamManagerChat } from '../services/managerChatApi';
import type { ChatImageAttachment, ChatMessage } from '../types/chat';
import type { GoogleServiceId } from '../types/workspace';
import { createChatSessionId } from '../utils/chatStreamParser';

interface UseManagerChatOptions {
  highThinkingEnabled: boolean;
  onChatActivity?: (title: string, detail: string, serviceIds?: GoogleServiceId[]) => void;
}

export function useManagerChat({
  highThinkingEnabled,
  onChatActivity,
}: UseManagerChatOptions) {
  const { services, enabledServiceIds, isWorkspaceConnected, user } = useServices();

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
    }) => {
      const trimmed = params.promptText.trim();
      if (!trimmed && params.attachments.length === 0) return;

      // Cancel any in-flight stream cleanly
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const nowIso = new Date().toISOString();
      const userMsgId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const assistantMsgId = `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      // Filter focus tags to currently active (non-paused) services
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
            } else if (event.type === 'text_delta') {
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
    },
    [activeServicesList, highThinkingEnabled, isWorkspaceConnected, onChatActivity, user?.displayName]
  );

  const sendMessage = useCallback(
    async (
      promptText: string,
      attachments: ChatImageAttachment[] = [],
      focusedServices: GoogleServiceId[] = []
    ) => {
      const current = messagesRef.current;
      await executeTurn({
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

  const regenerateMessage = useCallback(
    async (assistantMessageId: string) => {
      const current = messagesRef.current;
      const targetIndex = current.findIndex((m) => m.id === assistantMessageId);
      if (targetIndex <= 0) return;

      // Find the immediately preceding user message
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
    stopStreaming,
    regenerateMessage,
    resetChat,
  };
}
