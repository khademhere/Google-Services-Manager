export const LIVE_INPUT_SAMPLE_RATE = 16000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24000;
export const SILENCE_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes
export const SPEECH_ACTIVITY_RMS_THRESHOLD = 0.014;

/**
 * Downsamples mono Float32 audio from an arbitrary browser AudioContext sample rate
 * (commonly 44.1kHz or 48kHz) to 16-bit signed little-endian PCM at 16kHz for Gemini Live.
 */
export function downsampleFloat32ToInt16Pcm(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = LIVE_INPUT_SAMPLE_RATE
): Int16Array {
  if (input.length === 0) return new Int16Array(0);
  if (inputSampleRate <= 0 || targetSampleRate <= 0) {
    throw new Error('Sample rates must be positive numbers');
  }

  if (Math.round(inputSampleRate) === Math.round(targetSampleRate)) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, input[i]));
      out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    }
    return out;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const result = new Int16Array(outputLength);

  for (let outIdx = 0; outIdx < outputLength; outIdx += 1) {
    const start = Math.floor(outIdx * ratio);
    const end = Math.min(input.length, Math.floor((outIdx + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let i = start; i < end; i += 1) {
      sum += input[i];
      count += 1;
    }
    const sample = count > 0 ? sum / count : input[Math.min(start, input.length - 1)];
    const clamped = Math.max(-1, Math.min(1, sample));
    result[outIdx] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }

  return result;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Encodes a 16-bit signed little-endian PCM Int16Array into base64 without relying on Node Buffer.
 */
export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  if (bytes.length === 0) return '';

  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_CHARS[(triplet >> 18) & 0x3f];
    out += BASE64_CHARS[(triplet >> 12) & 0x3f];
    out += hasB1 ? BASE64_CHARS[(triplet >> 6) & 0x3f] : '=';
    out += hasB2 ? BASE64_CHARS[triplet & 0x3f] : '=';
  }
  return out;
}

/**
 * Decodes a base64 PCM16 string into an Int16Array (works in both browser and Node).
 */
export function base64ToInt16(base64: string): Int16Array {
  const cleaned = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  if (!cleaned) return new Int16Array(0);

  let binary: string;
  if (typeof atob === 'function') {
    binary = atob(cleaned);
  } else {
    binary = Buffer.from(cleaned, 'base64').toString('binary');
  }

  const byteLen = binary.length - (binary.length % 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

/**
 * Converts signed 16-bit PCM samples to normalized Float32 [-1, 1] for Web Audio API playback.
 */
export function int16PcmToFloat32(pcm: Int16Array): Float32Array<ArrayBuffer> {
  const out = new Float32Array(new ArrayBuffer(pcm.length * 4));
  for (let i = 0; i < pcm.length; i += 1) {
    out[i] = pcm[i] / 32768;
  }
  return out;
}

/**
 * Computes normalized RMS audio amplitude clamped to [0, 1] for orb/waveform visualization.
 */
export function computeRmsAmplitude(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return Math.max(0, Math.min(1, rms));
}

/**
 * Cleans Markdown, raw URLs, code blocks, and table pipes from text before Standard Voice
 * speechSynthesis readback so spoken summaries sound natural.
 */
export function stripMarkdownForSpeech(markdown: string): string {
  if (!markdown) return '';
  let text = markdown;
  // Remove fenced code blocks
  text = text.replace(/```[\s\S]*?```/g, ' ');
  // Remove markdown tables (lines containing multiple pipes)
  text = text.replace(/^\|.*\|$/gm, ' ');
  // Convert markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1');
  // Remove raw URLs
  text = text.replace(/https?:\/\/\S+/g, '');
  // Remove markdown headings, bold/italic, inline code, list bullets
  text = text.replace(/[`*_~#>]+/g, '');
  text = text.replace(/^\s*[-+•]\s+/gm, '');
  // Collapse whitespace
  text = text.replace(/\s+/g, ' ').trim();

  // Keep spoken readback concise (first ~420 chars on sentence boundary)
  if (text.length > 420) {
    const slice = text.slice(0, 420);
    const lastPeriod = Math.max(
      slice.lastIndexOf('. '),
      slice.lastIndexOf('! '),
      slice.lastIndexOf('? ')
    );
    text = lastPeriod > 140 ? slice.slice(0, lastPeriod + 1) : `${slice.trim()}...`;
  }
  return text;
}

export function getLiveWebSocketUrl(loc?: { protocol: string; host: string }): string {
  const target =
    loc ??
    (typeof window !== 'undefined'
      ? { protocol: window.location.protocol, host: window.location.host }
      : { protocol: 'http:', host: 'localhost:3000' });
  const wsProtocol = target.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProtocol}//${target.host}/api/live`;
}
