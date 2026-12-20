import type { ChatImageAttachment, ChatStreamEvent } from '../types/chat';
import type { GoogleServiceId } from '../types/workspace';
import { parseSseBuffer } from '../utils/chatStreamParser';

export interface ManagerChatRequestPayload {
  sessionId: string;
  message: string;
  images: ChatImageAttachment[];
  activeServices: GoogleServiceId[];
  focusedServices: GoogleServiceId[];
  workspaceConnected: boolean;
  userDisplayName?: string;
  highThinking: boolean;
  resetSession?: boolean;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  accessToken?: string | null;
  savedRoutines?: Array<{
    name: string;
    triggerPhrase: string;
    serviceIds: GoogleServiceId[];
    instructions: string;
  }>;
  sessionContextSummary?: string;
}

export async function streamManagerChat(
  payload: ManagerChatRequestPayload,
  onEvent: (event: ChatStreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (payload.accessToken) {
    headers.Authorization = `Bearer ${payload.accessToken}`;
  }

  const response = await fetch('/api/manager/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sessionId: payload.sessionId,
      message: payload.message,
      images: payload.images.map((img) => ({
        mimeType: img.mimeType,
        data: img.base64Data,
        name: img.name,
      })),
      activeServices: payload.activeServices,
      focusedServices: payload.focusedServices,
      workspaceConnected: payload.workspaceConnected,
      userDisplayName: payload.userDisplayName,
      highThinking: payload.highThinking,
      resetSession: Boolean(payload.resetSession),
      history: payload.history,
      savedRoutines: payload.savedRoutines,
      sessionContextSummary: payload.sessionContextSummary,
    }),
    signal,
  });

  if (!response.ok) {
    if (response.status === 429) {
      onEvent({
        type: 'error',
        code: 'RATE_LIMITED',
        message: 'Paused briefly due to rate limit — click to retry.',
      });
      return;
    }
    let errorMessage = `Request failed (${response.status}).`;
    let errorCode = 'REQUEST_FAILED';
    try {
      const json = (await response.json()) as { error?: string; code?: string };
      if (json.error) errorMessage = json.error;
      if (json.code) errorCode = json.code;
    } catch {
      // Ignore parse error on non-JSON failure body
    }
    onEvent({ type: 'error', code: errorCode, message: errorMessage });
    return;
  }

  if (!response.body) {
    onEvent({
      type: 'error',
      code: 'EMPTY_STREAM',
      message: 'Streaming response body was unavailable.',
    });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parsed = parseSseBuffer(buffer);
      buffer = parsed.remainder;
      for (const event of parsed.events) {
        onEvent(event);
      }
    }

    // Flush any remaining bytes
    buffer += decoder.decode();
    if (buffer.trim()) {
      const flushed = parseSseBuffer(`${buffer}\n\n`);
      for (const event of flushed.events) {
        onEvent(event);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
