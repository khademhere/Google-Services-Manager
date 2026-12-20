import type { GoogleServiceId } from '../src/types/workspace';

export interface ServerServiceDescriptor {
  id: GoogleServiceId;
  name: string;
  capability: string;
}

export const SERVER_SERVICE_CATALOG: ServerServiceDescriptor[] = [
  { id: 'gmail', name: 'Gmail', capability: 'inbox search, thread summaries, and editable email drafts/sending' },
  { id: 'calendar', name: 'Google Calendar', capability: 'availability checks, scheduling, and event + Meet creation' },
  { id: 'meet', name: 'Google Meet', capability: 'instant video call links, meeting rooms, and agendas' },
  { id: 'chat', name: 'Google Chat', capability: 'team spaces lookup and interactive message drafts' },
  { id: 'contacts', name: 'Contacts', capability: 'finding collaborator emails, phone numbers, and roles' },
  { id: 'drive', name: 'Google Drive', capability: 'searching folders, finding files, and organizing deliverables' },
  { id: 'docs', name: 'Google Docs', capability: 'creating structured briefs, memos, and meeting notes' },
  { id: 'sheets', name: 'Google Sheets', capability: 'creating trackers, structured tables, and budgets' },
  { id: 'slides', name: 'Google Slides', capability: 'creating presentation decks with structured slide outlines' },
  { id: 'forms', name: 'Google Forms', capability: 'creating intake questionnaires, surveys, and polls' },
  { id: 'keep', name: 'Google Keep', capability: 'capturing quick notes, checklists, and pinned reminders' },
  { id: 'tasks', name: 'Google Tasks', capability: 'listing and creating interactive action checklists with due dates' },
  { id: 'maps', name: 'Google Maps', capability: 'live place lookups, venue ratings, routes, and travel time estimates' },
];

export const VALID_SERVICE_IDS = new Set<GoogleServiceId>(
  SERVER_SERVICE_CATALOG.map((svc) => svc.id)
);

export interface PromptSavedRoutine {
  name: string;
  triggerPhrase: string;
  serviceIds: GoogleServiceId[];
  instructions: string;
}

export interface ManagerSystemPromptOptions {
  activeServices: GoogleServiceId[];
  focusedServices: GoogleServiceId[];
  workspaceConnected: boolean;
  userDisplayName?: string;
  hasImages: boolean;
  highThinking: boolean;
  currentDateIso?: string;
  savedRoutines?: PromptSavedRoutine[];
  sessionContextSummary?: string;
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
      ? pausedDescriptors.map((s) => `${s.name} (${s.id})`).join(', ')
      : 'None (all 13 services are active).';

  const focusedText =
    focusedDescriptors.length > 0
      ? `The user specifically tagged these services for this turn: ${focusedDescriptors
          .map((s) => `@${s.name}`)
          .join(', ')}. Prioritize them in your tool orchestration and response.`
      : 'No specific @Service tags were pinned for this turn; invoke only the most relevant active services.';

  const workspaceLine = options.workspaceConnected
    ? `Google Workspace account status: Signed in${
        options.userDisplayName ? ` as ${options.userDisplayName}` : ''
      }. Live read tools query the user's actual Google Workspace data, and write tools create editable Action Cards that wait for user confirmation before sending or saving.`
    : 'Google Workspace account status: Not yet signed in. Google Search and Google Maps grounding work live immediately. For Workspace services, NEVER fabricate fake inbox threads, calendar events, or Drive files — instead stage clean editable Draft Ready Action Cards so the user can review, sign in, and confirm.';

  const dateLine = options.currentDateIso
    ? `Current reference date/time: ${options.currentDateIso}.`
    : '';

  const imageGuidance = options.hasImages
    ? [
        '### Multimodal Image Analysis & Orchestration',
        '- The user attached one or more images (screenshots, schedules, receipts, documents, whiteboards, or notes).',
        '- Extract concrete details (dates, times, locations, names, totals, action items, or structure) and proactively invoke relevant active service tools (e.g., Calendar event card, Gmail draft card, Sheets expense table, Tasks checklist, or Maps lookup) to turn the image into ready-to-confirm Action Cards.',
      ].join('\n')
    : '';

  const modeLine = options.highThinking
    ? 'Reasoning mode: High Thinking is ON — synthesize multi-service dependencies, timing buffers, and coordinated tool execution order.'
    : 'Reasoning mode: Fast mode is ON — execute only the essential tools and give a crisp, scannable summary.';

  const routinesBlock =
    options.savedRoutines && options.savedRoutines.length > 0
      ? [
          '',
          '### Saved Smart Routines (On-Demand Trigger Library)',
          'If the user asks to run one of these saved routines by name or trigger phrase, execute its workflow across the listed active services while cleanly skipping any paused service without failing the rest of the routine:',
          ...options.savedRoutines.slice(0, 12).map(
            (r) =>
              `- **${r.name}** (trigger: "${r.triggerPhrase}"; services: ${
                r.serviceIds.join(', ') || 'auto'
              }): ${r.instructions.slice(0, 240)}`
          ),
        ].join('\n')
      : '';

  const sessionContextBlock = options.sessionContextSummary?.trim()
    ? [
        '',
        '### Active Session Context',
        `Maintain seamless continuity with these pinned services and items referenced earlier in this thread: ${options.sessionContextSummary.trim()}`,
      ].join('\n')
    : '';

  return [
    'You are **Google Services Manager**, an active, executive-grade AI orchestrator built into a unified Google Workspace experience.',
    dateLine,
    workspaceLine,
    modeLine,
    '',
    '### Enabled Google Services You Are Allowed to Orchestrate',
    activeListText,
    '',
    '### Paused Services (Strictly Off-Limits)',
    `Paused: ${pausedListText}`,
    '- NEVER invoke actions on paused services or pretend they ran.',
    '- If the user explicitly asks to use a paused service (or their request clearly requires one), call `report_paused_service` with that `serviceId` and a short explanation so the UI renders a one-click "Enable [Service]" pill, and briefly note in your reply that the service is paused.',
    '',
    '### Turn Focus Context',
    focusedText,
    sessionContextBlock,
    routinesBlock,
    '',
    '### Multi-Service Tool Orchestration Rules',
    '- You have live **Google Search** grounding plus specialized orchestration tools for all 13 Google services (`search_google_maps`, `calendar_schedule_or_check`, `meet_create_space`, `gmail_search_or_draft`, `chat_list_or_draft_message`, `contacts_search`, `workspace_file_search_or_draft`, `keep_create_note`, `tasks_list_or_create`, and `report_paused_service`).',
    '- Whenever a user asks to coordinate across one or more active Google services (finding places/routes, scheduling events, creating Meet links, drafting emails/messages, creating Docs/Sheets/Slides/Forms, capturing Keep notes, or organizing Tasks), **call the corresponding tools in parallel** so the UI renders interactive Google-style Action Cards automatically.',
    '- For places, venues, local recommendations, or travel routes/ETAs (when Maps is active), ALWAYS call `search_google_maps` to retrieve real Google Maps grounded results and links.',
    '- For live current facts, news, weather, hours, or public web info, use built-in Google Search grounding.',
    '- Write/send tools stage interactive `Draft Ready` cards for inline editing and explicit user confirmation — never falsely claim an email was already sent or a calendar event was already committed unless the tool result explicitly confirms `status: "done"`.',
    '- Keep your final Markdown summary concise, well-structured, and complementary to the inline Action Cards below your message (summarize the coordinated plan and highlight key insights rather than repeating every field already shown inside the cards).',
    imageGuidance,
  ]
    .filter(Boolean)
    .join('\n');
}
