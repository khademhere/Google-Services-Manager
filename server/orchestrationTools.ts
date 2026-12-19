import type {
  GroundingCitation,
  MapsPlaceItem,
  OrchestrationStep,
} from '../src/types/chat';
import type { GoogleServiceId } from '../src/types/workspace';
import { SERVER_SERVICE_CATALOG, VALID_SERVICE_IDS } from './managerPrompt';

export interface OrchestrationFunctionTool {
  type: 'function';
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export type OrchestrationTool =
  | { type: 'google_search' }
  | OrchestrationFunctionTool;

export const SERVICE_DEEP_LINKS: Record<
  GoogleServiceId,
  { url: string; label: string; name: string }
> = {
  gmail: { url: 'https://mail.google.com', label: 'Open in Gmail', name: 'Gmail' },
  calendar: { url: 'https://calendar.google.com', label: 'Open in Calendar', name: 'Google Calendar' },
  meet: { url: 'https://meet.google.com', label: 'Open in Meet', name: 'Google Meet' },
  chat: { url: 'https://chat.google.com', label: 'Open in Chat', name: 'Google Chat' },
  contacts: { url: 'https://contacts.google.com', label: 'Open in Contacts', name: 'Contacts' },
  drive: { url: 'https://drive.google.com', label: 'Open in Drive', name: 'Google Drive' },
  docs: { url: 'https://docs.google.com', label: 'Open in Docs', name: 'Google Docs' },
  sheets: { url: 'https://sheets.google.com', label: 'Open in Sheets', name: 'Google Sheets' },
  slides: { url: 'https://slides.google.com', label: 'Open in Slides', name: 'Google Slides' },
  forms: { url: 'https://forms.google.com', label: 'Open in Forms', name: 'Google Forms' },
  keep: { url: 'https://keep.google.com', label: 'Open in Keep', name: 'Google Keep' },
  tasks: { url: 'https://tasks.google.com', label: 'Open in Tasks', name: 'Google Tasks' },
  maps: { url: 'https://maps.google.com', label: 'Open in Maps', name: 'Google Maps' },
};

export function getServiceDisplayName(serviceId: GoogleServiceId): string {
  return (
    SERVICE_DEEP_LINKS[serviceId]?.name ||
    SERVER_SERVICE_CATALOG.find((s) => s.id === serviceId)?.name ||
    serviceId
  );
}

/**
 * Resolves which Google service(s) a tool call requires so we strictly enforce
 * the user's active/paused service toggles before running any action.
 */
export function resolveRequiredServicesForTool(
  toolName: string,
  args: Record<string, unknown>
): GoogleServiceId[] {
  switch (toolName) {
    case 'search_google_maps':
      return ['maps'];
    case 'calendar_schedule_or_check': {
      const includeMeet = Boolean(args.includeMeet);
      return includeMeet ? ['calendar', 'meet'] : ['calendar'];
    }
    case 'meet_create_space':
      return ['meet'];
    case 'gmail_search_or_draft':
      return ['gmail'];
    case 'chat_list_or_draft_message':
      return ['chat'];
    case 'contacts_search':
      return ['contacts'];
    case 'workspace_file_search_or_draft': {
      const target = typeof args.serviceId === 'string' ? args.serviceId : 'drive';
      if (VALID_SERVICE_IDS.has(target as GoogleServiceId)) {
        return [target as GoogleServiceId];
      }
      return ['drive'];
    }
    case 'keep_create_note':
      return ['keep'];
    case 'tasks_list_or_create':
      return ['tasks'];
    default:
      return [];
  }
}

export function checkServiceAccess(
  requiredServices: GoogleServiceId[],
  activeServices: GoogleServiceId[]
): { allowed: boolean; pausedServiceIds: GoogleServiceId[] } {
  const activeSet = new Set(activeServices);
  const pausedServiceIds = requiredServices.filter((id) => !activeSet.has(id));
  return {
    allowed: pausedServiceIds.length === 0,
    pausedServiceIds,
  };
}

export function buildRunningStepForTool(
  callId: string,
  toolName: string,
  args: Record<string, unknown>
): OrchestrationStep {
  const action = typeof args.action === 'string' ? args.action : '';
  switch (toolName) {
    case 'search_google_maps':
      return {
        id: callId,
        serviceId: 'maps',
        label: 'Searching Google Maps...',
        completedLabel: 'Searched Google Maps',
        status: 'running',
      };
    case 'calendar_schedule_or_check':
      return {
        id: callId,
        serviceId: 'calendar',
        label:
          action === 'list'
            ? 'Checking Google Calendar...'
            : Boolean(args.includeMeet)
              ? 'Preparing Calendar Event & Meet...'
              : 'Preparing Calendar Event...',
        completedLabel:
          action === 'list'
            ? 'Checked Google Calendar'
            : Boolean(args.includeMeet)
              ? 'Calendar Event & Meet ready'
              : 'Calendar Event ready',
        status: 'running',
      };
    case 'meet_create_space':
      return {
        id: callId,
        serviceId: 'meet',
        label: 'Preparing Google Meet room...',
        completedLabel: 'Google Meet room ready',
        status: 'running',
      };
    case 'gmail_search_or_draft':
      return {
        id: callId,
        serviceId: 'gmail',
        label: action === 'search' ? 'Searching Gmail...' : 'Drafting Gmail message...',
        completedLabel: action === 'search' ? 'Searched Gmail' : 'Gmail draft ready',
        status: 'running',
      };
    case 'chat_list_or_draft_message':
      return {
        id: callId,
        serviceId: 'chat',
        label: action === 'list_spaces' ? 'Checking Google Chat...' : 'Drafting Chat update...',
        completedLabel: action === 'list_spaces' ? 'Checked Google Chat' : 'Chat update ready',
        status: 'running',
      };
    case 'contacts_search':
      return {
        id: callId,
        serviceId: 'contacts',
        label: 'Searching Contacts...',
        completedLabel: 'Searched Contacts',
        status: 'running',
      };
    case 'workspace_file_search_or_draft': {
      const target =
        typeof args.serviceId === 'string' && VALID_SERVICE_IDS.has(args.serviceId as GoogleServiceId)
          ? (args.serviceId as GoogleServiceId)
          : 'drive';
      const name = getServiceDisplayName(target);
      return {
        id: callId,
        serviceId: target,
        label: action === 'search' ? `Searching ${name}...` : `Drafting ${name}...`,
        completedLabel: action === 'search' ? `Searched ${name}` : `${name} draft ready`,
        status: 'running',
      };
    }
    case 'keep_create_note':
      return {
        id: callId,
        serviceId: 'keep',
        label: 'Preparing Google Keep note...',
        completedLabel: 'Google Keep note ready',
        status: 'running',
      };
    case 'tasks_list_or_create':
      return {
        id: callId,
        serviceId: 'tasks',
        label: action === 'list' ? 'Checking Google Tasks...' : 'Building Google Tasks list...',
        completedLabel: action === 'list' ? 'Checked Google Tasks' : 'Google Tasks ready',
        status: 'running',
      };
    case 'report_paused_service': {
      const svc =
        typeof args.serviceId === 'string' && VALID_SERVICE_IDS.has(args.serviceId as GoogleServiceId)
          ? (args.serviceId as GoogleServiceId)
          : 'gmail';
      const name = getServiceDisplayName(svc);
      return {
        id: callId,
        serviceId: svc,
        label: `Checking ${name} access...`,
        completedLabel: `${name} is paused`,
        status: 'running',
      };
    }
    default:
      return {
        id: callId,
        serviceId: 'search',
        label: 'Coordinating Google service...',
        completedLabel: 'Step complete',
        status: 'running',
      };
  }
}

/**
 * Declares built-in Google Search grounding plus custom orchestration functions
 * covering all 13 enabled Google services and paused-service notices.
 * Note: google_maps is NEVER combined directly with google_search in the same
 * interaction request; instead `search_google_maps` runs a dedicated google_maps
 * sub-interaction server-side.
 */
export function buildOrchestrationTools(): OrchestrationTool[] {
  return [
    { type: 'google_search' },
    {
      type: 'function',
      name: 'search_google_maps',
      description:
        'Use live Google Maps grounding to find real places, venues, coffee shops, restaurants, addresses, ratings, reviews, or routes/ETAs. Only call when Google Maps is active.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Place search or route query, e.g. "top rated coffee shops near Union Square San Francisco" or "driving time from SFO to Palo Alto".',
          },
          locationHint: {
            type: 'string',
            description: 'Optional neighborhood, city, or landmark context.',
          },
          latitude: {
            type: 'number',
            description: 'Optional latitude if explicitly known.',
          },
          longitude: {
            type: 'number',
            description: 'Optional longitude if explicitly known.',
          },
        },
        required: ['query'],
      },
    },
    {
      type: 'function',
      name: 'calendar_schedule_or_check',
      description:
        'Check upcoming Google Calendar events (action="list") OR stage an interactive Google Calendar event card with optional Google Meet video link (action="draft_event").',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['list', 'draft_event'],
            description: 'Use "list" to inspect upcoming events or "draft_event" to stage a new event card.',
          },
          summary: { type: 'string', description: 'Event title for draft_event.' },
          date: { type: 'string', description: 'Event date in YYYY-MM-DD format.' },
          startTime: { type: 'string', description: 'Start time in HH:MM (24-hour) format.' },
          endTime: { type: 'string', description: 'End time in HH:MM (24-hour) format.' },
          location: { type: 'string', description: 'Optional venue or address.' },
          description: { type: 'string', description: 'Event agenda or notes.' },
          attendees: {
            type: 'array',
            items: { type: 'string' },
            description: 'List of attendee email addresses.',
          },
          includeMeet: {
            type: 'boolean',
            description: 'Set true to attach a Google Meet video conferencing link.',
          },
        },
        required: ['action'],
      },
    },
    {
      type: 'function',
      name: 'meet_create_space',
      description:
        'Stage an interactive Google Meet video room card with agenda and one-click creation / join link.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Meeting title or topic.' },
          agenda: { type: 'string', description: 'Brief agenda or talking points.' },
          attendees: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional list of expected attendees.',
          },
        },
        required: ['title'],
      },
    },
    {
      type: 'function',
      name: 'gmail_search_or_draft',
      description:
        'Search recent Gmail messages (action="search") OR stage an editable interactive Gmail draft card (action="draft") for the user to review, edit, save, or send.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['search', 'draft'],
            description: 'Use "search" to query live inbox messages or "draft" to compose an email card.',
          },
          query: { type: 'string', description: 'Gmail search query when action="search".' },
          to: { type: 'string', description: 'Recipient email address(es), comma-separated.' },
          cc: { type: 'string', description: 'Optional CC email address(es).' },
          subject: { type: 'string', description: 'Email subject line.' },
          body: { type: 'string', description: 'Polished plain-text email body.' },
        },
        required: ['action'],
      },
    },
    {
      type: 'function',
      name: 'chat_list_or_draft_message',
      description:
        'List Google Chat spaces (action="list_spaces") OR stage an editable Google Chat message card (action="draft_message").',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['list_spaces', 'draft_message'],
          },
          spaceName: { type: 'string', description: 'Target Google Chat space or team channel name.' },
          messageText: { type: 'string', description: 'Draft message content for Google Chat.' },
        },
        required: ['action'],
      },
    },
    {
      type: 'function',
      name: 'contacts_search',
      description:
        'Look up people, emails, phone numbers, or organizations in Google Contacts.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Person name, email fragment, or company.' },
        },
        required: ['query'],
      },
    },
    {
      type: 'function',
      name: 'workspace_file_search_or_draft',
      description:
        'Search Google Drive/Docs/Sheets/Slides/Forms (action="search") OR stage a structured creation card (action="draft_file") for a Google Doc, Sheet, Slides deck, Form, or Drive deliverable.',
      parameters: {
        type: 'object',
        properties: {
          serviceId: {
            type: 'string',
            enum: ['drive', 'docs', 'sheets', 'slides', 'forms'],
            description: 'Target Google Workspace file service.',
          },
          action: {
            type: 'string',
            enum: ['search', 'draft_file'],
          },
          query: { type: 'string', description: 'Search keywords when action="search".' },
          title: { type: 'string', description: 'Title of the document, spreadsheet, deck, or form.' },
          summary: { type: 'string', description: 'Brief 1-2 sentence overview of the file.' },
          highlights: {
            type: 'array',
            items: { type: 'string' },
            description: 'Key sections (Docs), slide titles (Slides), question prompts (Forms), or summary metrics (Sheets).',
          },
          contentDraft: {
            type: 'string',
            description: 'Full draft text for Google Docs, or description for Forms.',
          },
          sheetHeaders: {
            type: 'array',
            items: { type: 'string' },
            description: 'Column headers when serviceId="sheets".',
          },
          sheetRows: {
            type: 'array',
            items: {
              type: 'array',
              items: { type: 'string' },
            },
            description: 'Sample or extracted table rows when serviceId="sheets".',
          },
        },
        required: ['serviceId', 'action'],
      },
    },
    {
      type: 'function',
      name: 'keep_create_note',
      description:
        'Stage an editable Google Keep note or checklist card for quick reminders and idea capture.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Note title.' },
          body: { type: 'string', description: 'Note body text.' },
          checklistItems: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional checklist items inside the note.',
          },
          pinned: { type: 'boolean', description: 'Whether to mark the note as pinned.' },
        },
        required: ['title'],
      },
    },
    {
      type: 'function',
      name: 'tasks_list_or_create',
      description:
        'List existing Google Tasks (action="list") OR build an interactive Google Tasks checklist card (action="create_checklist") with editable titles and due dates.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['list', 'create_checklist'],
          },
          listTitle: { type: 'string', description: 'Checklist heading, e.g. "Follow-up Tasks".' },
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                due: { type: 'string', description: 'Optional due date (YYYY-MM-DD or short label).' },
              },
              required: ['title'],
            },
            description: 'Action items to include in the checklist card.',
          },
        },
        required: ['action'],
      },
    },
    {
      type: 'function',
      name: 'report_paused_service',
      description:
        'Call this whenever the user asks to use a Google service that is listed under Paused Services. Never invoke the paused service tool; call this instead so the UI renders a one-click "Enable [Service]" pill.',
      parameters: {
        type: 'object',
        properties: {
          serviceId: {
            type: 'string',
            enum: [
              'gmail',
              'calendar',
              'meet',
              'chat',
              'contacts',
              'drive',
              'docs',
              'sheets',
              'slides',
              'forms',
              'keep',
              'tasks',
              'maps',
            ],
          },
          reason: {
            type: 'string',
            description: 'Short explanation of what the Manager would do once enabled.',
          },
        },
        required: ['serviceId', 'reason'],
      },
    },
  ];
}

export function getFunctionOnlyTools(tools: OrchestrationTool[]): OrchestrationTool[] {
  return tools.filter((t) => t.type === 'function');
}

export function isQuotaRateLimitError(error: unknown): boolean {
  const errObj = error as { status?: number; code?: number | string; message?: string } | null;
  if (errObj?.status === 429 || errObj?.code === 429 || errObj?.code === 'RESOURCE_EXHAUSTED') {
    return true;
  }
  const msg = error instanceof Error ? error.message : String(errObj?.message ?? error ?? '');
  return /\b429\b|RESOURCE_EXHAUSTED|exceeded your current quota|rate[- ]?limit/i.test(msg);
}

/**
 * Merges initial `step.start` function arguments with streamed `arguments_delta`
 * JSON string chunks from `@google/genai` Interactions API SSE events.
 */
export function parseStreamedFunctionArguments(
  initialArgs: unknown,
  deltaChunks: string[]
): Record<string, unknown> {
  const base =
    initialArgs && typeof initialArgs === 'object'
      ? { ...(initialArgs as Record<string, unknown>) }
      : {};
  const joined = deltaChunks.join('').trim();
  if (!joined) return base;
  try {
    const parsed = JSON.parse(joined);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ...base, ...(parsed as Record<string, unknown>) };
    }
  } catch {
    // Preserve base args if streamed JSON is malformed
  }
  return base;
}

export function isSafeHttpUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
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
 * Extracts clickable Google Search `url_citation` annotations from Gemini Interactions steps.
 */
export function extractSearchCitationsFromSteps(steps: unknown): GroundingCitation[] {
  if (!Array.isArray(steps)) return [];
  const byUrl = new Map<string, GroundingCitation>();

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typed = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{
          type?: string;
          url?: string;
          title?: string;
          name?: string;
        }>;
      }>;
    };

    if (typed.type !== 'model_output' || !Array.isArray(typed.content)) continue;
    for (const block of typed.content) {
      if (!block || block.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        if (ann.type === 'url_citation' || ann.type === 'place_citation') {
          const safeUrl = isSafeHttpUrl(ann.url);
          if (!safeUrl || byUrl.has(safeUrl)) continue;
          let fallbackHost = safeUrl;
          try {
            fallbackHost = new URL(safeUrl).hostname.replace(/^www\./, '');
          } catch {
            // keep raw
          }
          byUrl.set(safeUrl, {
            id: `cit_${byUrl.size + 1}_${Math.random().toString(36).slice(2, 6)}`,
            title: (ann.title || ann.name || fallbackHost).trim(),
            url: safeUrl,
            sourceType: ann.type === 'place_citation' ? 'maps' : 'search',
          });
        }
      }
    }
  }

  return Array.from(byUrl.values());
}

/**
 * Extracts verified Google Maps places + citations from a `{ type: "google_maps" }` interaction's steps.
 */
export function extractMapsPlacesFromSteps(steps: unknown): {
  places: MapsPlaceItem[];
  citations: GroundingCitation[];
} {
  if (!Array.isArray(steps)) return { places: [], citations: [] };

  const placesByUrl = new Map<string, MapsPlaceItem>();
  const citations: GroundingCitation[] = [];

  const extractSnippet = (rawSnippets: unknown): string | undefined => {
    if (!Array.isArray(rawSnippets) || rawSnippets.length === 0) return undefined;
    const first = rawSnippets[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object') {
      const obj = first as { text?: string; snippet?: string; title?: string };
      const text = obj.text || obj.snippet || obj.title;
      if (typeof text === 'string' && text.trim()) return text.trim();
    }
    return undefined;
  };

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const typed = step as {
      type?: string;
      result?: Array<{
        places?: Array<{
          name?: string;
          url?: string;
          address?: string;
          rating?: string | number;
          review_snippets?: unknown[];
        }>;
      }>;
      content?: Array<{
        type?: string;
        annotations?: Array<{
          type?: string;
          name?: string;
          title?: string;
          url?: string;
          review_snippets?: unknown[];
        }>;
      }>;
    };

    if (typed.type === 'google_maps_result' && Array.isArray(typed.result)) {
      for (const res of typed.result) {
        if (!res || !Array.isArray(res.places)) continue;
        for (const place of res.places) {
          const safeUrl = isSafeHttpUrl(place?.url);
          if (!safeUrl) continue;
          const reviewSnippet = extractSnippet(place.review_snippets);
          const rating =
            place.rating !== undefined && place.rating !== null
              ? String(place.rating)
              : undefined;
          placesByUrl.set(safeUrl, {
            name: (place.name || 'Google Maps Place').trim(),
            address: typeof place.address === 'string' ? place.address : undefined,
            rating,
            mapUrl: safeUrl,
            reviewSnippet,
          });
        }
      }
    } else if (typed.type === 'model_output' && Array.isArray(typed.content)) {
      for (const block of typed.content) {
        if (!block || block.type !== 'text' || !Array.isArray(block.annotations)) continue;
        for (const ann of block.annotations) {
          if (!ann || typeof ann !== 'object') continue;
          const safeUrl = isSafeHttpUrl(ann.url);
          if (!safeUrl) continue;
          if (ann.type === 'place_citation' && !placesByUrl.has(safeUrl)) {
            placesByUrl.set(safeUrl, {
              name: (ann.name || ann.title || 'Google Maps Place').trim(),
              mapUrl: safeUrl,
              reviewSnippet: extractSnippet(ann.review_snippets),
            });
          } else if (ann.type === 'url_citation' && !placesByUrl.has(safeUrl)) {
            placesByUrl.set(safeUrl, {
              name: (ann.title || ann.name || 'Google Maps Result').trim(),
              mapUrl: safeUrl,
            });
          }
        }
      }
    }
  }

  const places = Array.from(placesByUrl.values());
  for (const place of places) {
    if (place.mapUrl) {
      citations.push({
        id: `map_cit_${citations.length + 1}_${Math.random().toString(36).slice(2, 6)}`,
        title: place.name,
        url: place.mapUrl,
        sourceType: 'maps',
        snippet: place.reviewSnippet,
      });
    }
  }

  return { places, citations };
}
