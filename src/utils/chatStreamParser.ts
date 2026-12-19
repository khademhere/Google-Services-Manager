import type { ChatImageAttachment, ChatStreamEvent } from '../types/chat';

export const CLIENT_ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const CLIENT_MAX_IMAGES = 4;
export const CLIENT_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB client cap

/**
 * Parses an incremental SSE buffer into complete JSON ChatStreamEvent objects
 * and returns any incomplete trailing chunk for the next read.
 */
export function parseSseBuffer(buffer: string): {
  events: ChatStreamEvent[];
  remainder: string;
} {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remainder = blocks.pop() ?? '';
  const events: ChatStreamEvent[] = [];

  for (const block of blocks) {
    const trimmedBlock = block.trim();
    if (!trimmedBlock) continue;

    const dataLines: string[] = [];
    for (const line of trimmedBlock.split('\n')) {
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) continue;
    const rawJson = dataLines.join('\n').trim();
    if (!rawJson || rawJson === '[DONE]') continue;

    try {
      const parsed = JSON.parse(rawJson) as ChatStreamEvent;
      if (parsed && typeof parsed === 'object' && typeof parsed.type === 'string') {
        events.push(parsed);
      }
    } catch {
      // Ignore malformed SSE event line rather than crashing the stream reader
    }
  }

  return { events, remainder };
}

/**
 * Validates that a dynamic Markdown URL uses a safe http: or https: scheme.
 */
export function getSafeExternalUrl(rawUrl?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates a File before converting it into a multimodal ChatImageAttachment.
 */
export function validateImageFileMetadata(file: {
  type: string;
  size: number;
  name: string;
}): string | null {
  const mime = (file.type || '').toLowerCase();
  if (!CLIENT_ALLOWED_IMAGE_TYPES.has(mime)) {
    return `"${file.name || 'File'}" is not a supported image format. Please attach PNG, JPEG, WebP, or GIF images.`;
  }
  if (file.size <= 0) {
    return `"${file.name || 'Image'}" appears to be empty.`;
  }
  if (file.size > CLIENT_MAX_IMAGE_BYTES) {
    return `"${file.name || 'Image'}" exceeds the 5 MB image limit.`;
  }
  return null;
}

/**
 * Converts a browser File into a ChatImageAttachment with both previewUrl and pure base64Data.
 */
export function readFileAsImageAttachment(file: File): Promise<ChatImageAttachment> {
  const validationError = validateImageFileMetadata(file);
  if (validationError) {
    return Promise.reject(new Error(validationError));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      if (!result.startsWith('data:') || commaIndex === -1) {
        reject(new Error(`Invalid image encoding for "${file.name}".`));
        return;
      }
      const base64Data = result.slice(commaIndex + 1);
      resolve({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name || 'Pasted image',
        mimeType: file.type.toLowerCase(),
        base64Data,
        previewUrl: result,
        sizeBytes: file.size,
      });
    };
    reader.readAsDataURL(file);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function createChatSessionId(): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `gsm_${randomPart.slice(0, 24)}`;
}
