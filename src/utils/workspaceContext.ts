import { GOOGLE_SERVICES } from '../data/googleServices';
import type {
  ActivityHistoryEntry,
  ActivitySource,
  ChatMessage,
  ChatSessionRecord,
  SessionContextItem,
  SessionContextSnapshot,
  SmartRoutine,
} from '../types/chat';
import type { GoogleServiceId } from '../types/workspace';

export const STARTER_SMART_ROUTINES: SmartRoutine[] = [
  {
    id: 'plan-my-day',
    name: 'Plan My Day',
    description:
      "Checks today's Calendar events, pending Google Tasks, and important Gmail messages to build a prioritized schedule.",
    triggerPhrase: 'Run Plan My Day',
    serviceIds: ['calendar', 'tasks', 'gmail'],
    instructions:
      "Review today's Google Calendar events, check my pending Google Tasks, and scan recent important Gmail threads. Combine them into a clear, prioritized schedule for today with time blocks and top 3 action items.",
    isStarter: true,
    updatedAt: '2026-01-01T08:00:00.000Z',
  },
  {
    id: 'prep-next-meet',
    name: 'Prep for Next Meet',
    description:
      'Finds the next Calendar/Meet session, pulls relevant Drive/Docs files or Gmail threads, and outlines talking points.',
    triggerPhrase: 'Prep for my next Meet',
    serviceIds: ['calendar', 'meet', 'drive', 'docs', 'gmail'],
    instructions:
      'Find my next upcoming Google Calendar / Google Meet session, look for related Google Drive or Docs files and recent Gmail threads with attendees, and prepare concise talking points and open questions.',
    isStarter: true,
    updatedAt: '2026-01-01T08:00:00.000Z',
  },
  {
    id: 'travel-route-brief',
    name: 'Travel & Route Brief',
    description:
      'Uses Google Maps and upcoming Calendar locations to summarize travel times, routes, and quick checklist items.',
    triggerPhrase: 'Run Travel and Route Brief',
    serviceIds: ['maps', 'calendar', 'tasks'],
    instructions:
      'Check upcoming Google Calendar events for locations, use Google Maps to estimate routes and travel times with a buffer, and stage a quick Google Tasks departure checklist for what to bring or confirm.',
    isStarter: true,
    updatedAt: '2026-01-01T08:00:00.000Z',
  },
  {
    id: 'workspace-digest',
    name: 'Workspace Digest',
    description:
      'Summarizes recent Gmail updates, newly modified Drive/Docs/Sheets files, and open Tasks.',
    triggerPhrase: 'Run Workspace Digest',
    serviceIds: ['gmail', 'drive', 'docs', 'sheets', 'tasks'],
    instructions:
      'Create a crisp Workspace Digest covering recent priority Gmail updates, newly modified Google Drive, Docs, and Sheets files, and open Google Tasks that need attention next.',
    isStarter: true,
    updatedAt: '2026-01-01T08:00:00.000Z',
  },
];

const SERVICE_NAME_MAP = new Map<string, string>(
  GOOGLE_SERVICES.map((svc) => [svc.id, svc.name])
);
SERVICE_NAME_MAP.set('search', 'Google Search');

export function getServiceLabel(serviceId: GoogleServiceId | 'search'): string {
  return SERVICE_NAME_MAP.get(serviceId) || serviceId;
}

function normalizePhrase(input: string): string {
  return input
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detects whether a typed or spoken prompt explicitly asks to trigger one of the saved routines
 * (e.g., "Run Plan My Day", "Prep for my next Meet", "start workspace digest").
 */
export function matchRoutineFromUserText(
  text: string,
  routines: SmartRoutine[]
): SmartRoutine | null {
  const normalized = normalizePhrase(text);
  if (!normalized || normalized.length > 120) return null;

  const withoutGreeting = normalized
    .replace(/^(please\s+)?(hey\s+manager\s+|hi\s+manager\s+|ok\s+manager\s+|manager\s+)/, '')
    .trim();

  const strippedCommand = withoutGreeting
    .replace(/^(run|start|trigger|execute|launch|do|use)\s+(my\s+|the\s+)?/, '')
    .replace(/\s+routine$/, '')
    .trim();

  for (const routine of routines) {
    const normName = normalizePhrase(routine.name);
    const normTrigger = normalizePhrase(routine.triggerPhrase);
    const normTriggerStripped = normTrigger
      .replace(/^(run|start|trigger|execute|launch)\s+(my\s+|the\s+)?/, '')
      .trim();

    if (
      normalized === normName ||
      normalized === normTrigger ||
      withoutGreeting === normName ||
      withoutGreeting === normTrigger ||
      (strippedCommand && strippedCommand === normName) ||
      (strippedCommand && normTriggerStripped && strippedCommand === normTriggerStripped)
    ) {
      return routine;
    }

    // Match natural phrasing like "can you run plan my day for me"
    if (
      normName.length >= 6 &&
      (/\b(run|start|trigger|execute|launch)\b/.test(withoutGreeting) ||
        withoutGreeting.startsWith('prep for') ||
        withoutGreeting.startsWith('plan my')) &&
      (withoutGreeting.includes(normName) ||
        (normTriggerStripped.length >= 6 && withoutGreeting.includes(normTriggerStripped)))
    ) {
      return routine;
    }
  }

  return null;
}

export interface RoutineExecutionPlan {
  routine: SmartRoutine;
  runnableServices: GoogleServiceId[];
  skippedServices: GoogleServiceId[];
  promptText: string;
}

/**
 * Builds an execution prompt for a Smart Routine that gracefully skips any paused services
 * without failing the rest of the routine.
 */
export function buildRoutineExecutionPlan(
  routine: SmartRoutine,
  activeServices: GoogleServiceId[]
): RoutineExecutionPlan {
  const activeSet = new Set(activeServices);
  const runnableServices = routine.serviceIds.filter((id) => activeSet.has(id));
  const skippedServices = routine.serviceIds.filter((id) => !activeSet.has(id));

  const runnableNames = runnableServices.map((id) => getServiceLabel(id)).join(', ');
  const skippedNames = skippedServices.map((id) => getServiceLabel(id)).join(', ');

  const lines: string[] = [
    `Execute Smart Routine: "${routine.name}".`,
    `Instructions: ${routine.instructions.trim()}`,
  ];

  if (runnableServices.length > 0) {
    lines.push(`Coordinate across these active services: ${runnableNames}.`);
  }

  if (skippedServices.length > 0) {
    lines.push(
      `Note: ${skippedNames} ${skippedServices.length === 1 ? 'is' : 'are'} currently paused — cleanly skip ${
        skippedServices.length === 1 ? 'it' : 'them'
      } without failing the rest of the routine, and mention briefly that you skipped ${
        skippedServices.length === 1 ? 'it' : 'them'
      }.`
    );
  }

  return {
    routine,
    runnableServices,
    skippedServices,
    promptText: lines.join('\n'),
  };
}

const TITLE_STOP_PREFIXES =
  /^(please|can you|could you|hey manager|hi manager|manager|help me|i need to|i want to|run my|run the|run)\s+/i;

/**
 * Automatically produces a crisp 3–5 word session title from the first user message.
 */
export function generateSessionTitle(firstUserText: string): string {
  const trimmed = firstUserText.trim();
  if (!trimmed) return 'New Manager Session';

  // If this was a Smart Routine execution prompt, extract the routine name cleanly
  const routineMatch = trimmed.match(/^Execute Smart Routine:\s*"([^"]+)"/i);
  if (routineMatch && routineMatch[1]) {
    return routineMatch[1].trim().slice(0, 48);
  }

  let cleaned = trimmed
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[`*_#>\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip up to 2 conversational opener phrases
  for (let i = 0; i < 2; i += 1) {
    cleaned = cleaned.replace(TITLE_STOP_PREFIXES, '').trim();
  }

  const words = cleaned
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-zA-Z0-9@]+|[^a-zA-Z0-9]+$/g, ''))
    .filter((w) => w.length > 0);

  if (words.length === 0) return 'New Manager Session';

  const selected = words.slice(0, Math.min(5, Math.max(3, words.length)));
  const rawTitle = selected.join(' ');
  const formatted = rawTitle.charAt(0).toUpperCase() + rawTitle.slice(1);
  return formatted.length > 48 ? `${formatted.slice(0, 45).trim()}...` : formatted;
}

/**
 * Extracts a compact Session Context Snapshot summarizing pinned services and
 * recently created/referenced items in an active conversation thread.
 */
export function buildSessionContextSnapshot(
  messages: ChatMessage[],
  pinnedServices: GoogleServiceId[] = []
): SessionContextSnapshot {
  const touchedSet = new Set<GoogleServiceId>(pinnedServices);
  const itemsByKey = new Map<string, SessionContextItem>();

  for (const msg of messages) {
    if (Array.isArray(msg.focusedServices)) {
      for (const svc of msg.focusedServices) {
        touchedSet.add(svc);
      }
    }

    if (Array.isArray(msg.actionCards)) {
      for (const card of msg.actionCards) {
        touchedSet.add(card.serviceId);
        const statusLabel =
          card.status === 'done'
            ? 'Done'
            : card.status === 'draft_ready'
              ? 'Draft ready'
              : card.status === 'found'
                ? 'Found'
                : card.status === 'error'
                  ? 'Error'
                  : 'Pending';
        itemsByKey.set(card.id, {
          id: card.id,
          serviceId: card.serviceId,
          title: card.title,
          statusLabel,
          url: card.deepLinkUrl,
        });
      }
    }

    if (Array.isArray(msg.citations)) {
      for (const cit of msg.citations.slice(0, 3)) {
        const key = `cit_${cit.url}`;
        if (!itemsByKey.has(key)) {
          itemsByKey.set(key, {
            id: cit.id,
            serviceId: cit.sourceType === 'maps' ? 'maps' : 'search',
            title: cit.title,
            statusLabel: cit.sourceType === 'maps' ? 'Maps place' : 'Web source',
            url: cit.url,
          });
        }
      }
    }
  }

  const recentItems = Array.from(itemsByKey.values()).slice(-8).reverse();
  const touchedServices = Array.from(touchedSet);

  const summaryParts: string[] = [];
  if (pinnedServices.length > 0) {
    summaryParts.push(
      `Pinned services: ${pinnedServices.map((s) => getServiceLabel(s)).join(', ')}.`
    );
  }
  if (recentItems.length > 0) {
    const itemLines = recentItems
      .slice(0, 5)
      .map((item) => `${getServiceLabel(item.serviceId)}: "${item.title}" (${item.statusLabel})`);
    summaryParts.push(`Recent session items: ${itemLines.join('; ')}.`);
  }

  return {
    pinnedServices,
    touchedServices,
    recentItems,
    compactSummary: summaryParts.join(' ').slice(0, 650),
  };
}

export type ActivityStatusFilter = 'all' | 'done' | 'draft' | 'pending' | 'skipped_error';

export interface ActivityFilterState {
  serviceId: GoogleServiceId | 'search' | 'all';
  source: ActivitySource | 'all';
  status: ActivityStatusFilter;
  searchQuery: string;
}

export function filterActivityEntries(
  entries: ActivityHistoryEntry[],
  filters: ActivityFilterState
): ActivityHistoryEntry[] {
  const q = filters.searchQuery.trim().toLowerCase();

  return entries.filter((entry) => {
    if (filters.serviceId !== 'all' && entry.serviceId !== filters.serviceId) {
      return false;
    }

    const effectiveSource: ActivitySource = entry.source ?? 'chat';
    if (filters.source !== 'all' && effectiveSource !== filters.source) {
      return false;
    }

    if (filters.status !== 'all') {
      if (filters.status === 'done' && entry.status !== 'completed') return false;
      if (filters.status === 'draft' && entry.status !== 'draft') return false;
      if (filters.status === 'pending' && entry.status !== 'pending') return false;
      if (
        filters.status === 'skipped_error' &&
        entry.status !== 'paused' &&
        entry.status !== 'error'
      ) {
        return false;
      }
    }

    if (q) {
      const haystack = [
        entry.actionLabel,
        entry.detail,
        getServiceLabel(entry.serviceId),
        effectiveSource,
        entry.sessionTitle || '',
        entry.routineName || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export interface ActivityDateGroup {
  label: 'Today' | 'Yesterday' | 'Earlier';
  entries: ActivityHistoryEntry[];
}

export function groupActivityEntriesByDate(
  entries: ActivityHistoryEntry[],
  referenceNow: Date = new Date()
): ActivityDateGroup[] {
  const startOfToday = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate()
  ).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;

  const today: ActivityHistoryEntry[] = [];
  const yesterday: ActivityHistoryEntry[] = [];
  const earlier: ActivityHistoryEntry[] = [];

  for (const entry of entries) {
    const ts = Date.parse(entry.timestamp);
    if (Number.isNaN(ts) || ts >= startOfToday) {
      today.push(entry);
    } else if (ts >= startOfYesterday) {
      yesterday.push(entry);
    } else {
      earlier.push(entry);
    }
  }

  const groups: ActivityDateGroup[] = [];
  if (today.length > 0) groups.push({ label: 'Today', entries: today });
  if (yesterday.length > 0) groups.push({ label: 'Yesterday', entries: yesterday });
  if (earlier.length > 0) groups.push({ label: 'Earlier', entries: earlier });
  return groups;
}

/**
 * Strips heavy image base64 blobs before persisting chat sessions to localStorage so
 * rendered Action Cards, transcripts, and history survive reloads without exceeding storage quota.
 */
export function sanitizeSessionsForStorage(
  sessions: ChatSessionRecord[],
  maxSessions = 25
): ChatSessionRecord[] {
  return sessions.slice(0, maxSessions).map((session) => ({
    ...session,
    messages: session.messages.slice(-60).map((msg) => ({
      ...msg,
      isStreaming: false,
      isThinking: false,
      attachments: msg.attachments?.map((att) => ({
        ...att,
        // Drop raw multi-MB base64 payload on disk while keeping name/type/size metadata
        base64Data: '',
        previewUrl: '',
      })),
    })),
  }));
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

/**
 * Writes JSON safely to localStorage with automatic progressive fallback on QuotaExceededError.
 */
export function safeWriteStorageJson<T>(
  storage: StorageLike | null | undefined,
  key: string,
  value: T,
  shrinkSteps?: Array<(current: T) => T>
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    if (shrinkSteps && shrinkSteps.length > 0) {
      let current = value;
      for (const shrink of shrinkSteps) {
        current = shrink(current);
        try {
          storage.setItem(key, JSON.stringify(current));
          return true;
        } catch {
          // Try next progressively smaller snapshot
        }
      }
    }
    return false;
  }
}
