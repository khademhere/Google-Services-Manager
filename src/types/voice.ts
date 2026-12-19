import type {
  GroundingCitation,
  ManagerActionCard,
  OrchestrationStep,
  OrchestrationStepStatus,
  PausedServiceNotice,
} from './chat';
import type { GoogleServiceId } from './workspace';

export type VoiceSessionStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'acting'
  | 'speaking'
  | 'error';

export type VoiceMode = 'live' | 'standard';

export type VoiceViewMode = 'closed' | 'overlay' | 'mini';

export type VoicePresetId = 'Zephyr' | 'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Aoede';

export interface VoicePresetOption {
  id: VoicePresetId;
  label: string;
  tone: string;
}

export const VOICE_PRESET_OPTIONS: VoicePresetOption[] = [
  { id: 'Zephyr', label: 'Zephyr', tone: 'Bright & calm' },
  { id: 'Puck', label: 'Puck', tone: 'Upbeat & brisk' },
  { id: 'Kore', label: 'Kore', tone: 'Crisp & composed' },
  { id: 'Charon', label: 'Charon', tone: 'Deep & steady' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Warm & confident' },
  { id: 'Aoede', label: 'Aoede', tone: 'Clear & conversational' },
];

export const DEFAULT_VOICE_PRESET: VoicePresetId = 'Zephyr';

export interface LiveCaptionEntry {
  id: string;
  role: 'user' | 'assistant' | 'action';
  text: string;
  timestamp: string;
  serviceId?: GoogleServiceId | 'search';
  stepStatus?: OrchestrationStepStatus;
  detail?: string;
}

export interface VoiceTurnSyncUpdate {
  turnKey: string;
  userText?: string;
  assistantText?: string;
  isStreaming?: boolean;
  stepStart?: OrchestrationStep;
  stepDone?: {
    stepId: string;
    status: OrchestrationStepStatus;
    detail?: string;
  };
  actionCard?: ManagerActionCard;
  pausedNotice?: PausedServiceNotice;
  citations?: GroundingCitation[];
  groundingNotice?: string;
}
