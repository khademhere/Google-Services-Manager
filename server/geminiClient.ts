import { GoogleGenAI } from '@google/genai';

export class GeminiConfigError extends Error {
  readonly code: string;

  constructor(message: string, code = 'API_KEY_MISSING') {
    super(message);
    this.name = 'GeminiConfigError';
    this.code = code;
  }
}

let cachedClient: GoogleGenAI | null = null;
let cachedKeySignature = '';

/**
 * Shared server-side Gemini client utility.
 * Reads GEMINI_API_KEY exclusively from server process.env and sets the required telemetry User-Agent.
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiConfigError(
      'Gemini API key is not configured yet. Please check or select your API key in Settings > Secrets.',
      'API_KEY_MISSING'
    );
  }

  // Re-initialize cleanly if the runtime secret rotated
  const keySig = `${apiKey.length}:${apiKey.slice(0, 6)}:${apiKey.slice(-4)}`;
  if (!cachedClient || cachedKeySignature !== keySig) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKeySignature = keySig;
  }

  return cachedClient;
}
