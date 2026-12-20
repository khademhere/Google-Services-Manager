import type { ChatSessionRecord, SmartRoutine } from '../types/chat';
import type {
  GoogleServiceItem,
  GoogleServiceId,
  NavigationViewMeta,
  ThemeMode,
  WorkspaceViewId,
} from '../types/workspace';

export type GlobalPaletteActionId =
  | 'new-session'
  | 'toggle-thinking'
  | 'toggle-theme'
  | 'toggle-voice'
  | 'open-shortcuts'
  | 'open-settings';

export type GlobalPaletteItemKind =
  | 'action'
  | 'routine'
  | 'view'
  | 'session'
  | 'service';

export interface GlobalPaletteItem {
  id: string;
  kind: GlobalPaletteItemKind;
  label: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  badge?: string;
  isActive?: boolean;
  actionId?: GlobalPaletteActionId;
  targetView?: WorkspaceViewId;
  serviceId?: GoogleServiceId;
  routineId?: string;
  routineServiceIds?: GoogleServiceId[];
  sessionId?: string;
}

export interface GlobalPaletteGroup {
  id: string;
  label: string;
  items: GlobalPaletteItem[];
}

export interface BuildGlobalPaletteContext {
  services: readonly GoogleServiceItem[];
  enabledServiceIds: GoogleServiceId[];
  views: readonly NavigationViewMeta[];
  routines: SmartRoutine[];
  sessions: ChatSessionRecord[];
  activeSessionId: string;
  activeView: WorkspaceViewId;
  theme: ThemeMode;
  highThinkingEnabled: boolean;
  isVoiceOpen: boolean;
}

export interface KeyboardShortcutEntry {
  keys: string[];
  label: string;
  description: string;
}

export interface KeyboardShortcutGroup {
  title: string;
  items: KeyboardShortcutEntry[];
}

export const KEYBOARD_SHORTCUT_GROUPS: KeyboardShortcutGroup[] = [
  {
    title: 'Navigation & Quick Jump',
    items: [
      {
        keys: ['Ctrl', 'K'],
        label: 'Command Palette',
        description: 'Jump to tabs, 13 Google services, routines, or sessions',
      },
      {
        keys: ['/'],
        label: 'Focus Manager Prompt',
        description: 'Jump straight into the bottom Manager input bar',
      },
      {
        keys: ['?'],
        label: 'Keyboard Shortcuts',
        description: 'Open or close this quick shortcuts reference',
      },
      {
        keys: ['Esc'],
        label: 'Close Overlay',
        description: 'Dismiss active dialogs, drawers, or popovers',
      },
    ],
  },
  {
    title: 'Manager & Live Voice',
    items: [
      {
        keys: ['Ctrl', 'Shift', 'N'],
        label: 'New Session',
        description: 'Start a fresh Manager conversation thread',
      },
      {
        keys: ['Ctrl', 'Shift', 'V'],
        label: 'Live Voice Mode',
        description: 'Start, expand, or minimize Talk to Manager voice',
      },
    ],
  },
  {
    title: 'Prompt Composer',
    items: [
      {
        keys: ['Enter'],
        label: 'Send Prompt',
        description: 'Send your message or attached images to the Manager',
      },
      {
        keys: ['Shift', 'Enter'],
        label: 'New Line',
        description: 'Insert a line break inside the prompt composer',
      },
    ],
  },
];

/**
 * Pure helper determining whether global single-key shortcuts ('/', '?') should be ignored
 * because the user is currently typing inside an editable field.
 */
export function shouldIgnoreGlobalShortcut(
  target: {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  } | null
): boolean {
  if (!target) return false;
  const tag = (target.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  const role = target.getAttribute?.('role');
  if (role === 'textbox' || role === 'combobox' || role === 'searchbox') {
    return true;
  }
  return false;
}

/**
 * Builds grouped Command Palette items across Quick Actions, Smart Routines,
 * Navigation Tabs, Recent Sessions, and all 13 Google Services.
 */
export function buildGlobalPaletteGroups(
  query: string,
  ctx: BuildGlobalPaletteContext
): GlobalPaletteGroup[] {
  const normalized = query.trim().toLowerCase();
  const isSearching = normalized.length > 0;
  const enabledSet = new Set(ctx.enabledServiceIds);

  const matches = (item: GlobalPaletteItem): boolean => {
    if (!isSearching) return true;
    const haystack = `${item.label} ${item.subtitle} ${item.keywords}`.toLowerCase();
    return normalized
      .split(/\s+/)
      .filter(Boolean)
      .every((token) => haystack.includes(token));
  };

  // 1. Quick Actions
  const quickActions: GlobalPaletteItem[] = [
    {
      id: 'act:new-session',
      kind: 'action',
      actionId: 'new-session',
      label: 'New Session',
      subtitle: 'Start a fresh Manager conversation thread',
      keywords: 'new chat thread session clear reset',
      shortcut: 'Ctrl+Shift+N',
    },
    {
      id: 'act:toggle-voice',
      kind: 'action',
      actionId: 'toggle-voice',
      label: ctx.isVoiceOpen ? 'Focus Live Voice Session' : 'Launch Live Voice Mode',
      subtitle: 'Talk hands-free to Google Services Manager',
      keywords: 'voice talk speak mic audio live gemini',
      shortcut: 'Ctrl+Shift+V',
      badge: ctx.isVoiceOpen ? 'Active' : undefined,
    },
    {
      id: 'act:toggle-thinking',
      kind: 'action',
      actionId: 'toggle-thinking',
      label: ctx.highThinkingEnabled ? 'Switch to Fast Mode' : 'Enable High Thinking Mode',
      subtitle: ctx.highThinkingEnabled
        ? 'Currently High Thinking — switch for quicker replies'
        : 'Currently Fast — enable deeper multi-service reasoning',
      keywords: 'thinking high fast reasoning brain model mode',
      badge: ctx.highThinkingEnabled ? 'High ON' : 'Fast',
    },
    {
      id: 'act:toggle-theme',
      kind: 'action',
      actionId: 'toggle-theme',
      label: ctx.theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
      subtitle:
        ctx.theme === 'dark'
          ? 'Use crisp Google Workspace Light surfaces'
          : 'Use Gemini Dark surfaces',
      keywords: 'theme dark light appearance mode color',
    },
    {
      id: 'act:open-shortcuts',
      kind: 'action',
      actionId: 'open-shortcuts',
      label: 'Keyboard Shortcuts',
      subtitle: 'View all global power-user keyboard shortcuts',
      keywords: 'shortcuts keys help hotkeys ?',
      shortcut: '?',
    },
    {
      id: 'act:open-settings',
      kind: 'action',
      actionId: 'open-settings',
      label: 'Workspace Settings',
      subtitle: 'Configure theme, rail layout, and thinking default',
      keywords: 'settings preferences config rail',
    },
  ];

  // 2. Smart Routines
  const routineItems: GlobalPaletteItem[] = ctx.routines.map((routine) => ({
    id: `routine:${routine.id}`,
    kind: 'routine',
    routineId: routine.id,
    routineServiceIds: routine.serviceIds,
    label: routine.name,
    subtitle: `${routine.description} · Trigger: "${routine.triggerPhrase}"`,
    keywords: `routine workflow run ${routine.name} ${routine.triggerPhrase} ${routine.serviceIds.join(' ')}`,
    badge: 'Run',
  }));

  // 3. Navigation Tabs
  const viewItems: GlobalPaletteItem[] = ctx.views.map((view) => ({
    id: `view:${view.id}`,
    kind: 'view',
    targetView: view.id,
    label: view.label,
    subtitle: view.description,
    keywords: `tab view navigate go open ${view.label} ${view.id}`,
    isActive: ctx.activeView === view.id,
    badge: ctx.activeView === view.id ? 'Current' : undefined,
  }));

  // 4. Recent Chat Sessions (only meaningful sessions or current active)
  const sessionItems: GlobalPaletteItem[] = ctx.sessions
    .filter((s) => s.messages.length > 0 || s.id === ctx.activeSessionId)
    .slice(0, isSearching ? 20 : 4)
    .map((session) => ({
      id: `session:${session.id}`,
      kind: 'session',
      sessionId: session.id,
      label: session.title || 'Untitled Session',
      subtitle:
        session.messages.length === 0
          ? 'Empty session'
          : `${session.messages.length} ${session.messages.length === 1 ? 'message' : 'messages'}`,
      keywords: `session chat history conversation thread ${session.title}`,
      isActive: session.id === ctx.activeSessionId,
      badge: session.id === ctx.activeSessionId ? 'Active' : undefined,
    }));

  // 5. All 13 Google Services
  const serviceItems: GlobalPaletteItem[] = ctx.services.map((svc) => {
    const enabled = enabledSet.has(svc.id);
    return {
      id: `svc:${svc.id}`,
      kind: 'service',
      serviceId: svc.id,
      label: svc.name,
      subtitle: svc.summary,
      keywords: `service google app peek inspect ${svc.name} ${svc.shortName} ${svc.categoryLabel} ${svc.id}`,
      badge: enabled ? 'Active' : 'Paused',
    };
  });

  const groups: GlobalPaletteGroup[] = [
    {
      id: 'routines',
      label: 'Smart Routines',
      items: (isSearching ? routineItems.filter(matches) : routineItems.slice(0, 4)),
    },
    {
      id: 'actions',
      label: 'Quick Actions',
      items: quickActions.filter(matches),
    },
    {
      id: 'views',
      label: 'Workspace Views',
      items: viewItems.filter(matches),
    },
    {
      id: 'sessions',
      label: 'Recent Sessions',
      items: sessionItems.filter(matches),
    },
    {
      id: 'services',
      label: 'Google Services (13)',
      items: serviceItems.filter(matches),
    },
  ];

  return groups.filter((group) => group.items.length > 0);
}

export function flattenPaletteGroups(groups: GlobalPaletteGroup[]): GlobalPaletteItem[] {
  const flat: GlobalPaletteItem[] = [];
  for (const group of groups) {
    flat.push(...group.items);
  }
  return flat;
}
