import type { GoogleServiceId } from './workspace';

export type ThinkingMode = 'high' | 'fast';

export interface ChatImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  /** Pure base64 payload (no data: prefix) for server multimodal requests */
  base64Data: string;
  /** Preview data URL for rendering thumbnails in the UI */
  previewUrl: string;
  sizeBytes: number;
}

/**
 * Extensible action card contract placed below Manager replies.
 * Prompt 4 plugs live interactive Google service cards (Maps previews, Meet links,
 * Calendar events, Gmail drafts, Drive/Docs/Sheets actions) directly into this slot
 * without refactoring the conversation thread.
 */
export type ManagerActionCardType =
  | 'maps_preview'
  | 'meet_link'
  | 'calendar_event'
  | 'gmail_draft'
  | 'drive_item'
  | 'tasks_checklist'
  | 'generic';

export interface ManagerActionCard {
  id: string;
  type: ManagerActionCardType;
  serviceId: GoogleServiceId;
  title: string;
  subtitle?: string;
  status?: 'proposed' | 'ready' | 'completed' | 'error';
  payload?: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  /** Focus @Service tags attached by the user for this turn */
  focusedServices?: GoogleServiceId[];
  /** Attached images sent by the user for multimodal analysis */
  attachments?: ChatImageAttachment[];
  /** High Thinking vs Fast mode used for this assistant turn */
  thinkingMode?: ThinkingMode;
  /** Thought summary streamed from Gemini (omitted/empty when skipped) */
  thoughtSummary?: string;
  /** True while Gemini is actively in its reasoning phase */
  isThinking?: boolean;
  /** True while this assistant turn is actively streaming */
  isStreaming?: boolean;
  /** True if the user pressed Stop mid-stream */
  wasStopped?: boolean;
  /** Structured error if Gemini call failed */
  error?: {
    code: string;
    message: string;
  };
  /** Extensible slot for Prompt 4 interactive Google service action cards */
  actionCards?: ManagerActionCard[];
}

export type ChatStreamEvent =
  | { type: 'thinking_start' }
  | { type: 'thought_delta'; text: string }
  | { type: 'text_delta'; text: string }
  | { type: 'done'; thinkingMode: ThinkingMode; hasThoughtSummary: boolean }
  | { type: 'error'; code: string; message: string };
