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

export type OrchestrationStepStatus = 'running' | 'completed' | 'paused' | 'error';

export interface OrchestrationStep {
  id: string;
  serviceId: GoogleServiceId | 'search';
  label: string;
  completedLabel?: string;
  status: OrchestrationStepStatus;
  detail?: string;
}

export interface GroundingCitation {
  id: string;
  title: string;
  url: string;
  sourceType: 'search' | 'maps';
  snippet?: string;
}

export interface PausedServiceNotice {
  serviceId: GoogleServiceId;
  serviceName: string;
  reason: string;
}

export type ManagerActionCardType =
  | 'maps_place'
  | 'calendar_event'
  | 'meet_link'
  | 'gmail_draft'
  | 'chat_message'
  | 'contact_card'
  | 'workspace_file'
  | 'keep_note'
  | 'tasks_checklist'
  | 'generic';

export type ManagerActionCardStatus =
  | 'done'
  | 'draft_ready'
  | 'found'
  | 'pending'
  | 'error';

export interface MapsPlaceItem {
  name: string;
  address?: string;
  rating?: string;
  distanceOrEta?: string;
  mapUrl?: string;
  reviewSnippet?: string;
}

export interface ContactPreviewItem {
  name: string;
  email?: string;
  phone?: string;
  organization?: string;
  role?: string;
}

export interface ChecklistTaskItem {
  id: string;
  title: string;
  due?: string;
  completed: boolean;
  taskListId?: string;
  googleTaskId?: string;
}

export interface ManagerActionCard {
  id: string;
  type: ManagerActionCardType;
  serviceId: GoogleServiceId;
  title: string;
  subtitle?: string;
  status: ManagerActionCardStatus;
  deepLinkUrl: string;
  deepLinkLabel: string;
  requiresConfirmation?: boolean;
  resultMessage?: string;
  payload: Record<string, unknown>;
}

export type ActivitySource = 'chat' | 'voice' | 'routine';

export type ActivityStatus = 'completed' | 'draft' | 'pending' | 'paused' | 'error';

/**
 * Structured activity history record emitted for every executed/staged Manager action
 * across Text Chat, Live Voice, and Smart Routines.
 */
export interface ActivityHistoryEntry {
  id: string;
  timestamp: string;
  serviceId: GoogleServiceId | 'search';
  actionLabel: string;
  status: ActivityStatus;
  detail: string;
  url?: string;
  source?: ActivitySource;
  sessionId?: string;
  sessionTitle?: string;
  routineName?: string;
}

export interface SmartRoutine {
  id: string;
  name: string;
  description: string;
  triggerPhrase: string;
  serviceIds: GoogleServiceId[];
  instructions: string;
  isStarter?: boolean;
  lastRunAt?: string;
  updatedAt: string;
}

export interface ChatSessionRecord {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  pinnedServices: GoogleServiceId[];
  isCustomTitle?: boolean;
}

export interface SessionContextItem {
  id: string;
  serviceId: GoogleServiceId | 'search';
  title: string;
  statusLabel: string;
  url?: string;
}

export interface SessionContextSnapshot {
  pinnedServices: GoogleServiceId[];
  touchedServices: GoogleServiceId[];
  recentItems: SessionContextItem[];
  compactSummary: string;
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
  /** Live multi-service orchestration steps shown in the progress strip */
  orchestrationSteps?: OrchestrationStep[];
  /** Paused services flagged by the Manager for one-click re-enable */
  pausedServices?: PausedServiceNotice[];
  /** Google Search & Google Maps source citation links */
  citations?: GroundingCitation[];
  /** Subtle non-blocking notice when live Search/Maps grounding is rate-limited */
  groundingNotice?: string;
  /** Unified interactive Google service action cards */
  actionCards?: ManagerActionCard[];
}

export type ChatStreamEvent =
  | { type: 'thinking_start' }
  | { type: 'thought_delta'; text: string }
  | { type: 'tool_start'; step: OrchestrationStep }
  | {
      type: 'tool_done';
      stepId: string;
      status: OrchestrationStepStatus;
      detail?: string;
    }
  | { type: 'action_card'; card: ManagerActionCard }
  | { type: 'paused_service'; notice: PausedServiceNotice }
  | { type: 'citations'; citations: GroundingCitation[] }
  | { type: 'grounding_notice'; message: string }
  | { type: 'services_touched'; serviceIds: GoogleServiceId[] }
  | { type: 'text_delta'; text: string }
  | { type: 'done'; thinkingMode: ThinkingMode; hasThoughtSummary: boolean }
  | { type: 'error'; code: string; message: string };
