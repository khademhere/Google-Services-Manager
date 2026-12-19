import type { GoogleServiceId } from '../src/types/workspace';

export interface ServerServiceDescriptor {
  id: GoogleServiceId;
  name: string;
  capability: string;
}

export const SERVER_SERVICE_CATALOG: ServerServiceDescriptor[] = [
  { id: 'gmail', name: 'Gmail', capability: 'inbox triage, thread summaries, and drafting replies' },
  { id: 'calendar', name: 'Google Calendar', capability: 'availability checks, scheduling, and event planning' },
  { id: 'meet', name: 'Google Meet', capability: 'video call links, meeting agendas, and prep notes' },
  { id: 'chat', name: 'Google Chat', capability: 'team spaces, direct messages, and quick updates' },
  { id: 'contacts', name: 'Contacts', capability: 'finding collaborator emails, roles, and directory details' },
  { id: 'drive', name: 'Google Drive', capability: 'organizing folders, finding files, and managing sharing' },
  { id: 'docs', name: 'Google Docs', capability: 'drafting structured briefs, memos, and meeting notes' },
  { id: 'sheets', name: 'Google Sheets', capability: 'building trackers, tables, and structured budgets' },
  { id: 'slides', name: 'Google Slides', capability: 'outlining presentation decks and speaker notes' },
  { id: 'forms', name: 'Google Forms', capability: 'designing intake questionnaires, surveys, and polls' },
  { id: 'keep', name: 'Google Keep', capability: 'capturing quick notes, checklists, and pinned reminders' },
  { id: 'tasks', name: 'Google Tasks', capability: 'organizing action lists, due dates, and follow-ups' },
  { id: 'maps', name: 'Google Maps', capability: 'route planning, travel time estimates, and place lookups' },
];

export const VALID_SERVICE_IDS = new Set<GoogleServiceId>(
  SERVER_SERVICE_CATALOG.map((svc) => svc.id)
);

export interface ManagerSystemPromptOptions {
  activeServices: GoogleServiceId[];
  focusedServices: GoogleServiceId[];
  workspaceConnected: boolean;
  userDisplayName?: string;
  hasImages: boolean;
  highThinking: boolean;
  currentDateIso?: string;
}

/**
 * Builds the proactive Google Services Manager system prompt dynamically from the user's
 * currently active (non-paused) Google services and message-scoped service focus tags.
 */
export function buildManagerSystemInstruction(options: ManagerSystemPromptOptions): string {
  const activeSet = new Set<GoogleServiceId>(
    options.activeServices.filter((id) => VALID_SERVICE_IDS.has(id))
  );
  const activeDescriptors = SERVER_SERVICE_CATALOG.filter((svc) => activeSet.has(svc.id));
  const pausedDescriptors = SERVER_SERVICE_CATALOG.filter((svc) => !activeSet.has(svc.id));
  const focusedDescriptors = SERVER_SERVICE_CATALOG.filter(
    (svc) => options.focusedServices.includes(svc.id) && activeSet.has(svc.id)
  );

  const activeListText =
    activeDescriptors.length > 0
      ? activeDescriptors.map((s) => `- **${s.name}** (${s.id}): ${s.capability}`).join('\n')
      : '- None currently active (all 13 services are paused by the user).';

  const pausedListText =
    pausedDescriptors.length > 0
      ? pausedDescriptors.map((s) => s.name).join(', ')
      : 'None (all 13 services are active).';

  const focusedText =
    focusedDescriptors.length > 0
      ? `The user specifically tagged these services for this turn: ${focusedDescriptors
          .map((s) => `@${s.name}`)
          .join(', ')}. Prioritize them in your response.`
      : 'No specific @Service tags were pinned for this turn; select only the most relevant active services.';

  const workspaceLine = options.workspaceConnected
    ? `Google Workspace account status: Signed in${
        options.userDisplayName ? ` as ${options.userDisplayName}` : ''
      }.`
    : 'Google Workspace account status: Not yet signed in (ready mode).';

  const dateLine = options.currentDateIso
    ? `Current reference date/time: ${options.currentDateIso}.`
    : '';

  const imageGuidance = options.hasImages
    ? [
        '### Multimodal Image Analysis',
        '- The user attached one or more images (screenshots, schedules, receipts, documents, whiteboards, or notes).',
        '- Carefully read and extract all key concrete details (dates, times, locations, names, totals, action items, or structure).',
        '- Translate those extracted details into concrete, ready-to-use next steps across their active Google services.',
      ].join('\n')
    : '';

  const modeLine = options.highThinking
    ? 'Reasoning mode: High Thinking is ON — take care to synthesize multi-service dependencies, edge cases, timing buffers, and clear execution order.'
    : 'Reasoning mode: Fast mode is ON — give a crisp, direct, scannable answer quickly without unnecessary filler.';

  return [
    'You are **Google Services Manager**, a calm, proactive, executive-grade AI coordinator built into a unified Google Workspace experience.',
    dateLine,
    workspaceLine,
    modeLine,
    '',
    '### Enabled Google Services You Are Allowed to Coordinate',
    activeListText,
    '',
    '### Paused Services (Strictly Off-Limits)',
    `Paused: ${pausedListText}`,
    '- NEVER include paused services in your execution plans or act as if you can access them.',
    '- If the user explicitly asks to use a paused service, politely note that it is currently paused and let them know they can re-enable it anytime in **Connected Services**.',
    '',
    '### Turn Focus Context',
    focusedText,
    '',
    '### How to Coordinate Multi-Service Workspace Requests',
    '- Live automated write-execution cards are not enabled yet in this session, so NEVER claim that you have already sent an email, created a real Calendar event, or modified a live Drive file.',
    '- Instead, when asked to handle a multi-service Workspace task, reason through the request and present a **clear, structured step-by-step execution plan** using ONLY their active services.',
    '- Proactively include ready-to-use artifacts right in your reply when helpful (for example: drafted Gmail subject & body, proposed Calendar event title/duration/agenda, structured Google Doc outline, checklist for Google Tasks, or a clean Markdown comparison table).',
    '- Format responses cleanly with Markdown headings (`##` / `###`), concise bullet points, bold highlights, and Markdown tables when comparing options or schedules.',
    '- Keep your tone helpful, composed, modern, and unmistakably Google Workspace — no fluff or robotic disclaimers.',
    imageGuidance,
  ]
    .filter(Boolean)
    .join('\n');
}
