import {
  GoogleServiceItem,
  GroundingSourceBadge,
  NavigationViewMeta,
  RoutineTemplate,
  StarterPromptCard,
} from '../types/workspace';

export const NAVIGATION_VIEWS: NavigationViewMeta[] = [
  {
    id: 'home',
    label: 'Manager Home',
    description: 'Coordinate across your enabled Google services in one thread.',
    shortcut: 'G H',
  },
  {
    id: 'services',
    label: 'Connected Services',
    description: 'Connect Google Workspace, manage per-service access, and inspect live items.',
    shortcut: 'G S',
  },
  {
    id: 'routines',
    label: 'Routines',
    description: 'Automate recurring multi-service briefs and scheduled workflows.',
    shortcut: 'G R',
  },
  {
    id: 'activity',
    label: 'Activity Log',
    description: 'Review cross-service actions, sessions, and workspace changes.',
    shortcut: 'G A',
  },
];

export const GROUNDING_SOURCES: GroundingSourceBadge[] = [
  {
    id: 'search_data',
    label: 'Google Search Data',
    description: 'Live web grounding for verified, up-to-date answers.',
  },
  {
    id: 'maps_data',
    label: 'Google Maps Data',
    description: 'Real-time places, routes, and geographic context.',
  },
];

/**
 * Exact 13 Google Services enabled for Google Services Manager.
 * Synced across Connected Services Hub, 9-dot Apps Launcher, Command Bar, and Prompt Bar.
 */
export const GOOGLE_SERVICES: GoogleServiceItem[] = [
  // Communication & Scheduling (5)
  {
    id: 'gmail',
    name: 'Gmail',
    shortName: 'Gmail',
    category: 'communication',
    categoryLabel: 'Communication',
    summary: 'Triage inbox threads, summarize urgent messages, and prepare replies.',
    readyPreview: 'Connect Workspace to inspect recent inbox threads & unread counts.',
    accentColor: '#EA4335',
    tintBg: 'bg-[#FCE8E6]/70 dark:bg-[#EA4335]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },
  {
    id: 'calendar',
    name: 'Google Calendar',
    shortName: 'Calendar',
    category: 'communication',
    categoryLabel: 'Communication',
    summary: 'Check daily availability, inspect upcoming events, and coordinate schedules.',
    readyPreview: 'Connect Workspace to preview upcoming events & schedule blocks.',
    accentColor: '#1A73E8',
    tintBg: 'bg-[#E8F0FE]/80 dark:bg-[#4285F4]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },
  {
    id: 'meet',
    name: 'Google Meet',
    shortName: 'Meet',
    category: 'communication',
    categoryLabel: 'Communication',
    summary: 'Surface active Meet links, recent calls, and meeting preparation context.',
    readyPreview: 'Connect Workspace to inspect upcoming Meet links & recent sessions.',
    accentColor: '#00897B',
    tintBg: 'bg-[#E0F2F1]/80 dark:bg-[#00AC47]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },
  {
    id: 'chat',
    name: 'Google Chat',
    shortName: 'Chat',
    category: 'communication',
    categoryLabel: 'Communication',
    summary: 'Review team spaces, direct messages, and workspace updates.',
    readyPreview: 'Connect Workspace to list active Google Chat spaces.',
    accentColor: '#34A853',
    tintBg: 'bg-[#E6F4EA]/80 dark:bg-[#34A853]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },
  {
    id: 'contacts',
    name: 'Contacts',
    shortName: 'Contacts',
    category: 'communication',
    categoryLabel: 'Communication',
    summary: 'Look up collaborator emails, roles, and directory details.',
    readyPreview: 'Connect Workspace to browse synced Google Contacts.',
    accentColor: '#1A73E8',
    tintBg: 'bg-[#E8F0FE]/80 dark:bg-[#1A73E8]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },

  // Docs & Files (5)
  {
    id: 'drive',
    name: 'Google Drive',
    shortName: 'Drive',
    category: 'docs_files',
    categoryLabel: 'Docs & Files',
    summary: 'Search across folders, inspect recent edits, and coordinate shared files.',
    readyPreview: 'Connect Workspace to inspect recently modified Drive files.',
    accentColor: '#FBBC04',
    tintBg: 'bg-[#FEF7E0]/80 dark:bg-[#FBBC04]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },
  {
    id: 'docs',
    name: 'Google Docs',
    shortName: 'Docs',
    category: 'docs_files',
    categoryLabel: 'Docs & Files',
    summary: 'Draft structured briefs, summarize proposals, and review meeting notes.',
    readyPreview: 'Connect Workspace to inspect recent Google Docs.',
    accentColor: '#4285F4',
    tintBg: 'bg-[#E8F0FE]/80 dark:bg-[#4285F4]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },
  {
    id: 'sheets',
    name: 'Google Sheets',
    shortName: 'Sheets',
    category: 'docs_files',
    categoryLabel: 'Docs & Files',
    summary: 'Inspect trackers, budgets, and structured tabular spreadsheets.',
    readyPreview: 'Connect Workspace to inspect recent Google Sheets.',
    accentColor: '#34A853',
    tintBg: 'bg-[#E6F4EA]/80 dark:bg-[#34A853]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },
  {
    id: 'slides',
    name: 'Google Slides',
    shortName: 'Slides',
    category: 'docs_files',
    categoryLabel: 'Docs & Files',
    summary: 'Review slide decks, refine narratives, and prep presentation notes.',
    readyPreview: 'Connect Workspace to inspect recent Google Slides decks.',
    accentColor: '#F9AB00',
    tintBg: 'bg-[#FEF7E0]/80 dark:bg-[#FBBC04]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },
  {
    id: 'forms',
    name: 'Google Forms',
    shortName: 'Forms',
    category: 'docs_files',
    categoryLabel: 'Docs & Files',
    summary: 'Review survey forms, intake questionnaires, and collected data.',
    readyPreview: 'Connect Workspace to inspect recent Google Forms.',
    accentColor: '#7627BB',
    tintBg: 'bg-[#F3E8FD]/80 dark:bg-[#A142F4]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },

  // Notes & Tasks (2)
  {
    id: 'keep',
    name: 'Google Keep',
    shortName: 'Keep',
    category: 'notes_tasks',
    categoryLabel: 'Notes & Tasks',
    summary: 'Coordinate quick capture notes, checklists, and pinned reminders.',
    readyPreview: 'Ready for Manager notes workflows (Enterprise API for direct sync).',
    accentColor: '#FBBC04',
    tintBg: 'bg-[#FEF7E0]/80 dark:bg-[#FBBC04]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: false,
    enterpriseOnlyApi: true,
  },
  {
    id: 'tasks',
    name: 'Google Tasks',
    shortName: 'Tasks',
    category: 'notes_tasks',
    categoryLabel: 'Notes & Tasks',
    summary: 'Track action lists, due dates, and cross-service follow-ups.',
    readyPreview: 'Connect Workspace to inspect your Google Tasks lists & items.',
    accentColor: '#1A73E8',
    tintBg: 'bg-[#E8F0FE]/80 dark:bg-[#4285F4]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: true,
  },

  // Location (1)
  {
    id: 'maps',
    name: 'Google Maps',
    shortName: 'Maps',
    category: 'location',
    categoryLabel: 'Location',
    summary: 'Plan routes, check travel times, and ground places with Google Maps data.',
    readyPreview: 'Maps Grounding ready for place lookups, directions & ETAs.',
    accentColor: '#34A853',
    tintBg: 'bg-[#E6F4EA]/80 dark:bg-[#34A853]/15',
    defaultEnabled: true,
    requiresWorkspaceOAuth: false,
  },
];

export const SERVICE_CATEGORY_FILTERS: { id: 'all' | GoogleServiceItem['category']; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'communication', label: 'Communication' },
  { id: 'docs_files', label: 'Docs & Files' },
  { id: 'notes_tasks', label: 'Notes & Tasks' },
  { id: 'location', label: 'Location' },
];

export const STARTER_PROMPTS: StarterPromptCard[] = [
  {
    id: 'route-and-meet',
    title: 'Plan a route & book a Meet',
    subtitle: 'Check travel time on Maps and add a Google Meet backup link to Calendar.',
    promptText:
      'Find the fastest route to downtown for my 2:00 PM client visit and create a backup Google Meet invite on Calendar.',
    serviceIds: ['maps', 'meet', 'calendar'],
  },
  {
    id: 'schedule-and-emails',
    title: "Check today's schedule & emails",
    subtitle: 'Review upcoming Calendar blocks alongside urgent threads in Gmail.',
    promptText:
      'Summarize my remaining Calendar events today and flag any unread Gmail messages that need a response before 5 PM.',
    serviceIds: ['calendar', 'gmail'],
  },
  {
    id: 'draft-and-share',
    title: 'Draft a doc & share it',
    subtitle: 'Structure a clean Google Doc in Drive and prepare a Gmail summary.',
    promptText:
      'Draft a crisp Q1 launch brief in Google Docs, organize it inside Drive, and prepare an email update for the team.',
    serviceIds: ['docs', 'drive', 'gmail'],
  },
  {
    id: 'workspace-updates',
    title: 'Summarize my workspace updates',
    subtitle: 'Pull key edits from Drive, active notes, and today’s follow-ups.',
    promptText:
      'Give me a unified brief of recent Drive edits, open Google Tasks items, and key spreadsheet updates for my current project.',
    serviceIds: ['drive', 'tasks', 'sheets'],
  },
];

export const DEFAULT_ROUTINES: RoutineTemplate[] = [
  {
    id: 'morning-briefing',
    title: 'Morning Workspace Briefing',
    schedule: 'Weekdays · 8:30 AM',
    summary: 'Combines today’s Calendar agenda, priority Gmail threads, and traffic estimate on Maps.',
    serviceIds: ['calendar', 'gmail', 'maps'],
    enabled: true,
  },
  {
    id: 'meet-prep',
    title: 'Client Meeting Prep',
    schedule: '15 min before external Meet',
    summary: 'Surfaces recent Drive files, Docs notes, and past email context before you join.',
    serviceIds: ['meet', 'drive', 'docs', 'gmail'],
    enabled: false,
  },
  {
    id: 'weekly-digest',
    title: 'Friday Progress Digest',
    schedule: 'Fridays · 4:00 PM',
    summary: 'Drafts a structured weekly recap Doc from updated Drive documents and completed tasks.',
    serviceIds: ['docs', 'drive', 'tasks'],
    enabled: false,
  },
];
