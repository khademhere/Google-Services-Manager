import type { GoogleServiceId } from '../src/types/workspace';
import { VALID_SERVICE_IDS } from './managerPrompt';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const MAX_IMAGES_PER_MESSAGE = 4;
export const MAX_IMAGE_BASE64_LENGTH = 8 * 1024 * 1024; // ~6 MB decoded binary
export const MAX_MESSAGE_CHARS = 12_000;
export const MAX_HISTORY_TURNS = 20;

export interface ValidatedImageInput {
  mimeType: string;
  data: string;
  name?: string;
}

export interface ValidatedHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface ValidatedSavedRoutine {
  name: string;
  triggerPhrase: string;
  serviceIds: GoogleServiceId[];
  instructions: string;
}

export interface ValidatedChatRequest {
  sessionId: string;
  message: string;
  images: ValidatedImageInput[];
  activeServices: GoogleServiceId[];
  focusedServices: GoogleServiceId[];
  workspaceConnected: boolean;
  userDisplayName?: string;
  highThinking: boolean;
  resetSession: boolean;
  history: ValidatedHistoryTurn[];
  savedRoutines: ValidatedSavedRoutine[];
  sessionContextSummary?: string;
}

export type ValidationResult =
  | { ok: true; value: ValidatedChatRequest }
  | { ok: false; error: string };

const SESSION_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/=\s]+$/;

function sanitizeServiceIdList(input: unknown): GoogleServiceId[] {
  if (!Array.isArray(input)) {
    return [];
  }
  const seen = new Set<GoogleServiceId>();
  const result: GoogleServiceId[] = [];
  for (const item of input) {
    if (typeof item === 'string' && VALID_SERVICE_IDS.has(item as GoogleServiceId)) {
      const id = item as GoogleServiceId;
      if (!seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }
  return result;
}

/**
 * Validates and normalizes incoming POST /api/manager/chat JSON bodies.
 */
export function validateChatRequest(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const raw = body as Record<string, unknown>;

  const rawSessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
  if (!SESSION_ID_PATTERN.test(rawSessionId)) {
    return { ok: false, error: 'A valid sessionId (8–64 alphanumeric characters) is required.' };
  }

  const message = typeof raw.message === 'string' ? raw.message.trim() : '';
  if (message.length > MAX_MESSAGE_CHARS) {
    return {
      ok: false,
      error: `Message is too long (maximum ${MAX_MESSAGE_CHARS.toLocaleString()} characters).`,
    };
  }

  const validatedImages: ValidatedImageInput[] = [];
  if (raw.images !== undefined) {
    if (!Array.isArray(raw.images)) {
      return { ok: false, error: 'Images field must be an array.' };
    }
    if (raw.images.length > MAX_IMAGES_PER_MESSAGE) {
      return {
        ok: false,
        error: `You can attach up to ${MAX_IMAGES_PER_MESSAGE} images per message.`,
      };
    }

    for (const img of raw.images) {
      if (!img || typeof img !== 'object' || Array.isArray(img)) {
        return { ok: false, error: 'Each attached image must be an object.' };
      }
      const imgObj = img as Record<string, unknown>;
      const mimeType = typeof imgObj.mimeType === 'string' ? imgObj.mimeType.trim().toLowerCase() : '';
      const rawData = typeof imgObj.data === 'string' ? imgObj.data.trim() : '';

      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
        return {
          ok: false,
          error: `Unsupported image type "${mimeType || 'unknown'}". Use PNG, JPEG, WebP, or GIF.`,
        };
      }
      if (!rawData || rawData.length > MAX_IMAGE_BASE64_LENGTH || !BASE64_PATTERN.test(rawData)) {
        return {
          ok: false,
          error: 'Attached image data is empty, invalid, or exceeds the 6 MB size limit.',
        };
      }
      validatedImages.push({
        mimeType,
        data: rawData.replace(/\s+/g, ''),
        name: typeof imgObj.name === 'string' ? imgObj.name.slice(0, 120) : undefined,
      });
    }
  }

  if (!message && validatedImages.length === 0) {
    return { ok: false, error: 'Please enter a message or attach an image to send.' };
  }

  const activeServices = sanitizeServiceIdList(raw.activeServices);
  const focusedServices = sanitizeServiceIdList(raw.focusedServices);
  const workspaceConnected = Boolean(raw.workspaceConnected);
  const highThinking = raw.highThinking !== false; // default ON
  const resetSession = Boolean(raw.resetSession);
  const userDisplayName =
    typeof raw.userDisplayName === 'string' && raw.userDisplayName.trim()
      ? raw.userDisplayName.trim().slice(0, 80)
      : undefined;

  const history: ValidatedHistoryTurn[] = [];
  if (Array.isArray(raw.history)) {
    const sliced = raw.history.slice(-MAX_HISTORY_TURNS);
    for (const item of sliced) {
      if (!item || typeof item !== 'object') continue;
      const turn = item as Record<string, unknown>;
      const role = turn.role === 'user' || turn.role === 'assistant' ? turn.role : null;
      const text = typeof turn.text === 'string' ? turn.text.trim() : '';
      if (role && text) {
        history.push({
          role,
          text: text.slice(0, 6000),
        });
      }
    }
  }

  const savedRoutines: ValidatedSavedRoutine[] = [];
  if (Array.isArray(raw.savedRoutines)) {
    for (const item of raw.savedRoutines.slice(0, 15)) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
      const triggerPhrase =
        typeof obj.triggerPhrase === 'string' ? obj.triggerPhrase.trim().slice(0, 80) : '';
      const instructions =
        typeof obj.instructions === 'string' ? obj.instructions.trim().slice(0, 800) : '';
      const serviceIds = sanitizeServiceIdList(obj.serviceIds);
      if (name && instructions) {
        savedRoutines.push({
          name,
          triggerPhrase: triggerPhrase || name,
          serviceIds,
          instructions,
        });
      }
    }
  }

  const sessionContextSummary =
    typeof raw.sessionContextSummary === 'string' && raw.sessionContextSummary.trim()
      ? raw.sessionContextSummary.trim().slice(0, 800)
      : undefined;

  return {
    ok: true,
    value: {
      sessionId: rawSessionId,
      message,
      images: validatedImages,
      activeServices,
      focusedServices,
      workspaceConnected,
      userDisplayName,
      highThinking,
      resetSession,
      history,
      savedRoutines,
      sessionContextSummary,
    },
  };
}

export interface FriendlyApiError {
  code: string;
  message: string;
  status: number;
}

/**
 * Maps Gemini API / server errors to safe, user-friendly guidance without leaking stack traces.
 */
export function mapGeminiError(err: unknown): FriendlyApiError {
  const errObj = err as { status?: number; code?: string | number; message?: string } | null;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : '';
  const status = typeof errObj?.status === 'number' ? errObj.status : 0;

  if (errObj?.code === 'API_KEY_MISSING') {
    return {
      code: 'API_KEY_MISSING',
      message:
        rawMessage ||
        'Gemini API key is not configured yet. Please check Settings > Secrets.',
      status: 503,
    };
  }

  if (
    status === 403 ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('API key not valid')
  ) {
    return {
      code: 'API_KEY_INVALID',
      message:
        'Gemini rejected the configured API key. Please verify or select a valid API key in Settings > Secrets.',
      status: 403,
    };
  }

  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('quota')) {
    return {
      code: 'RESOURCE_EXHAUSTED',
      message:
        'Gemini API rate limit or quota was reached. Please wait a moment and try again, or select a billing-enabled key in Settings > Secrets.',
      status: 429,
    };
  }

  if (status === 400 && rawMessage.toLowerCase().includes('image')) {
    return {
      code: 'INVALID_IMAGE',
      message:
        'One of the attached images could not be processed. Please attach a standard PNG, JPEG, WebP, or GIF image.',
      status: 400,
    };
  }

  if (status === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      code: 'MODEL_NOT_FOUND',
      message:
        'The requested Gemini model endpoint could not be reached. Please try again in a moment.',
      status: 404,
    };
  }

  return {
    code: 'GEMINI_REQUEST_FAILED',
    message:
      'Google Services Manager encountered an issue while reaching Gemini. Please try sending your message again.',
    status: 502,
  };
}
