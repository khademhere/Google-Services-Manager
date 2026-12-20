import { Behavior, Type, type FunctionDeclaration, type Schema } from '@google/genai';
import type { GoogleServiceId } from '../src/types/workspace';
import {
  SERVER_SERVICE_CATALOG,
  VALID_SERVICE_IDS,
  type PromptSavedRoutine,
} from './managerPrompt';
import {
  buildOrchestrationTools,
  isQuotaRateLimitError,
  type OrchestrationFunctionTool,
} from './orchestrationTools';

export const LIVE_VOICE_MODEL = 'gemini-4-live';
export const DEFAULT_LIVE_VOICE = 'Zephyr';

export interface LiveVoicePresetMeta {
  id: string;
  label: string;
  tone: string;
}

export const LIVE_VOICE_PRESETS: LiveVoicePresetMeta[] = [
  { id: 'Zephyr', label: 'Zephyr', tone: 'Bright & calm' },
  { id: 'Puck', label: 'Puck', tone: 'Upbeat & brisk' },
  { id: 'Kore', label: 'Kore', tone: 'Crisp & composed' },
  { id: 'Charon', label: 'Charon', tone: 'Deep & steady' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Warm & confident' },
  { id: 'Aoede', label: 'Aoede', tone: 'Clear & conversational' },
];

const VALID_VOICE_NAMES = new Set(LIVE_VOICE_PRESETS.map((v) => v.id));

export function isValidVoiceName(name: unknown): name is string {
  return typeof name === 'string' && VALID_VOICE_NAMES.has(name);
}

export function resolveVoiceName(name: unknown): string {
  return isValidVoiceName(name) ? name : DEFAULT_LIVE_VOICE;
}

function mapJsonTypeToGenAiType(rawType: unknown): Type {
  switch (rawType) {
    case 'object':
      return Type.OBJECT;
    case 'array':
      return Type.ARRAY;
    case 'boolean':
      return Type.BOOLEAN;
    case 'number':
      return Type.NUMBER;
    case 'integer':
      return Type.INTEGER;
    case 'string':
    default:
      return Type.STRING;
  }
}

function convertJsonSchemaToGenAiSchema(raw: Record<string, unknown>): Schema {
  const schema: Schema = {
    type: mapJsonTypeToGenAiType(raw.type),
  };

  if (typeof raw.description === 'string') {
    schema.description = raw.description;
  }

  if (Array.isArray(raw.enum)) {
    schema.enum = raw.enum.filter((item): item is string => typeof item === 'string');
  }

  if (raw.type === 'object' && raw.properties && typeof raw.properties === 'object') {
    const props: Record<string, Schema> = {};
    for (const [key, val] of Object.entries(raw.properties as Record<string, unknown>)) {
      if (val && typeof val === 'object') {
        props[key] = convertJsonSchemaToGenAiSchema(val as Record<string, unknown>);
      }
    }
    schema.properties = props;
    if (Array.isArray(raw.required)) {
      schema.required = raw.required.filter((item): item is string => typeof item === 'string');
    }
  }

  if (raw.type === 'array' && raw.items && typeof raw.items === 'object') {
    schema.items = convertJsonSchemaToGenAiSchema(raw.items as Record<string, unknown>);
  }

  return schema;
}

/**
 * Converts our Workspace orchestration functions plus live web search grounding
 * into `@google/genai` Live API FunctionDeclarations with `Behavior.NON_BLOCKING`
 * so tools run asynchronously without dead air during two-way speech.
 */
export function convertOrchestrationToolsToLiveDeclarations(): FunctionDeclaration[] {
  const baseTools = buildOrchestrationTools().filter(
    (t): t is OrchestrationFunctionTool => t.type === 'function'
  );

  const declarations: FunctionDeclaration[] = baseTools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    behavior: Behavior.NON_BLOCKING,
    parameters: convertJsonSchemaToGenAiSchema(tool.parameters as unknown as Record<string, unknown>),
  }));

  declarations.push({
    name: 'search_web_info',
    description:
      'Search live Google Search data for current news, facts, business hours, weather, travel info, or references needed to answer a spoken question accurately.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Concise web search query.',
        },
      },
      required: ['query'],
    },
  });

  return declarations;
}

export interface LiveSystemInstructionOptions {
  activeServices: GoogleServiceId[];
  workspaceConnected: boolean;
  userDisplayName?: string;
  currentDateIso?: string;
  recentHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
  savedRoutines?: PromptSavedRoutine[];
  sessionContextSummary?: string;
}

/**
 * Builds a concise, natural spoken persona for Google Services Manager Live Voice Mode.
 * Enforces active/paused service boundaries and prevents reading raw URLs/IDs/tables aloud.
 */
export function buildLiveManagerSystemInstruction(options: LiveSystemInstructionOptions): string {
  const activeSet = new Set(
    options.activeServices.filter((id) => VALID_SERVICE_IDS.has(id))
  );
  const activeList = SERVER_SERVICE_CATALOG.filter((svc) => activeSet.has(svc.id));
  const pausedList = SERVER_SERVICE_CATALOG.filter((svc) => !activeSet.has(svc.id));

  const today = (options.currentDateIso || new Date().toISOString()).slice(0, 10);

  const activeNames =
    activeList.length > 0 ? activeList.map((s) => s.name).join(', ') : 'None currently active';
  const pausedNames =
    pausedList.length > 0 ? pausedList.map((s) => s.name).join(', ') : 'None';

  const historySnippet = (options.recentHistory ?? [])
    .slice(-6)
    .filter((h) => h.text.trim().length > 0)
    .map((h) => `${h.role === 'user' ? 'User' : 'Manager'}: ${h.text.trim().slice(0, 260)}`)
    .join('\n');

  const lines: string[] = [
    'You are Google Services Manager speaking live with the user in real-time voice mode.',
    `Today's date: ${today}.`,
    options.userDisplayName ? `User's name: ${options.userDisplayName}.` : '',
    options.workspaceConnected
      ? 'Google Workspace account status: Connected (live read tools work directly; write drafts appear as interactive cards for one-click user confirmation).'
      : 'Google Workspace account status: Not signed in yet (never invent inbox emails, calendar events, contacts, or Drive files; you can still draft cards, check Google Maps, and search the web).',
    '',
    'SPOKEN STYLE RULES (CRITICAL):',
    '- Sound crisp, calm, proactive, and naturally conversational — like a top-tier Google executive assistant.',
    '- Keep spoken responses concise (usually 1 to 3 short sentences) unless the user specifically asks for a deeper walkthrough.',
    '- NEVER read raw URLs, web addresses, internal IDs, JSON fields, or Markdown tables/symbols aloud.',
    '- When you execute or stage a Google service action, confirm it verbally in plain English (for example: "I found two highly rated coffee spots near Union Square and drafted your Calendar invite with a Meet link — you can review and save it right in your workspace.").',
    '- All your tools run asynchronously. You may give a brief natural acknowledgment while a tool runs, then cleanly confirm the result once it returns.',
    '- If the user interrupts you, stop immediately and listen to their new request.',
    '',
    `ACTIVE GOOGLE SERVICES (${activeList.length}/${SERVER_SERVICE_CATALOG.length}): ${activeNames}.`,
    `PAUSED GOOGLE SERVICES (${pausedList.length}): ${pausedNames}.`,
    '- STRICT RULE: NEVER call tools belonging to a Paused Service. Instead, call `report_paused_service` and briefly tell the user that service is paused and they can enable it with one tap.',
    '- Use `search_google_maps` for places, venues, restaurants, ratings, addresses, or directions when Google Maps is active.',
    '- Use `search_web_info` for real-time web facts, news, or live lookups.',
  ];

  if (options.savedRoutines && options.savedRoutines.length > 0) {
    lines.push(
      '',
      'SAVED SMART ROUTINES (if the user speaks a routine name or trigger phrase, execute its workflow across active services and cleanly skip paused ones):',
      ...options.savedRoutines.slice(0, 12).map(
        (r) =>
          `- ${r.name} (trigger: "${r.triggerPhrase}"; services: ${
            r.serviceIds.join(', ') || 'auto'
          }): ${r.instructions.slice(0, 220)}`
      )
    );
  }

  if (options.sessionContextSummary?.trim()) {
    lines.push(
      '',
      `ACTIVE SESSION CONTEXT: ${options.sessionContextSummary.trim().slice(0, 600)}`
    );
  }

  if (historySnippet) {
    lines.push(
      '',
      'RECENT TEXT CONVERSATION CONTEXT (continue seamlessly from this thread if relevant):',
      historySnippet
    );
  }

  return lines.filter((line) => line !== undefined).join('\n');
}

export interface ClassifiedLiveError {
  code: string;
  message: string;
  shouldFallbackToStandard: boolean;
}

export function classifyLiveError(error: unknown, closeCode?: number, closeReason?: string): ClassifiedLiveError {
  const errObj = error as { code?: string | number; status?: number; message?: string } | null;
  const combinedText = [
    error instanceof Error ? error.message : String(errObj?.message ?? error ?? ''),
    closeReason || '',
  ]
    .filter(Boolean)
    .join(' ');

  if (errObj?.code === 'API_KEY_MISSING' || /API_KEY_MISSING|API key is not configured/i.test(combinedText)) {
    return {
      code: 'API_KEY_MISSING',
      message: 'Gemini API key is not configured yet. Please check Settings > Secrets.',
      shouldFallbackToStandard: false,
    };
  }

  if (
    isQuotaRateLimitError(error) ||
    closeCode === 1013 ||
    closeCode === 1008 ||
    /quota|rate[- ]?limit|resource_exhausted|429|concurrent|too many|capacity|unavailable/i.test(
      combinedText
    )
  ) {
    return {
      code: 'LIVE_QUOTA_REACHED',
      message: 'Live voice quota reached — switched to Standard Voice mode',
      shouldFallbackToStandard: true,
    };
  }

  if (/not found|unsupported|1007|invalid argument|live/i.test(combinedText)) {
    return {
      code: 'LIVE_UNAVAILABLE',
      message: 'Live voice session temporarily unavailable — switched to Standard Voice mode',
      shouldFallbackToStandard: true,
    };
  }

  return {
    code: 'LIVE_CONNECTION_ERROR',
    message:
      combinedText.trim() ||
      'Live voice connection was interrupted — switched to Standard Voice mode',
    shouldFallbackToStandard: true,
  };
}

/**
 * Validates that an incoming WebSocket upgrade Origin matches the request Host
 * (or localhost for local development) to guard against cross-site WebSocket hijacking.
 */
export function isAllowedWsOrigin(originHeader?: string, hostHeader?: string): boolean {
  if (!originHeader) {
    // Non-browser / same-origin clients without Origin header
    return true;
  }
  if (!hostHeader) return false;
  try {
    const parsedOrigin = new URL(originHeader);
    const originHost = parsedOrigin.host.toLowerCase();
    const expectedHost = hostHeader.split(',')[0].trim().toLowerCase();
    if (originHost === expectedHost) return true;

    // Allow localhost / 127.0.0.1 loopback mismatch during local preview
    const isLoopback = (h: string) =>
      h.startsWith('localhost:') ||
      h === 'localhost' ||
      h.startsWith('127.0.0.1:') ||
      h === '127.0.0.1';
    if (isLoopback(originHost) && isLoopback(expectedHost)) return true;

    return false;
  } catch {
    return false;
  }
}
