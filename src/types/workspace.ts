export type ThemeMode = 'light' | 'dark';

export type WorkspaceViewId = 'home' | 'services' | 'routines' | 'activity';

/**
 * Exact 13 enabled Google services for Google Services Manager.
 */
export type GoogleServiceId =
  | 'gmail'
  | 'calendar'
  | 'meet'
  | 'chat'
  | 'contacts'
  | 'drive'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'forms'
  | 'keep'
  | 'tasks'
  | 'maps';

export type ServiceCategory =
  | 'all'
  | 'communication'
  | 'docs_files'
  | 'notes_tasks'
  | 'location';

export type ServiceConnectionStatus = 'connected' | 'ready' | 'paused';

export interface GoogleServiceItem {
  id: GoogleServiceId;
  name: string;
  shortName: string;
  category: Exclude<ServiceCategory, 'all'>;
  categoryLabel: string;
  summary: string;
  readyPreview: string;
  accentColor: string;
  tintBg: string;
  defaultEnabled: boolean;
  requiresWorkspaceOAuth: boolean;
  enterpriseOnlyApi?: boolean;
}

export interface GroundingSourceBadge {
  id: 'search_data' | 'maps_data';
  label: string;
  description: string;
}

export interface ServicePeekItem {
  id: string;
  title: string;
  subtitle: string;
  timestamp?: string;
  url?: string;
}

export interface ServiceLiveSummary {
  status:
    | 'idle'
    | 'loading'
    | 'loaded'
    | 'empty'
    | 'error'
    | 'rate_limited'
    | 'enterprise_notice'
    | 'grounding_ready';
  summaryLine: string;
  itemCount?: number;
  items: ServicePeekItem[];
  errorMessage?: string;
  helpUrl?: string;
  helpLabel?: string;
  lastSyncedAt?: string;
  fetchedAt?: number;
}

export interface NavigationViewMeta {
  id: WorkspaceViewId;
  label: string;
  description: string;
  shortcut: string;
}

export interface StarterPromptCard {
  id: string;
  title: string;
  subtitle: string;
  promptText: string;
  serviceIds: GoogleServiceId[];
}

export interface RoutineTemplate {
  id: string;
  title: string;
  schedule: string;
  summary: string;
  serviceIds: GoogleServiceId[];
  enabled: boolean;
}

export interface ShellActivityEntry {
  id: string;
  timestamp: string;
  category: 'session' | 'service' | 'navigation';
  title: string;
  detail: string;
  serviceIds?: GoogleServiceId[];
}

export interface CommandPaletteItem {
  id: string;
  type: 'view' | 'service' | 'action';
  label: string;
  subtitle: string;
  targetView?: WorkspaceViewId;
  serviceId?: GoogleServiceId;
  actionId?: 'new-session' | 'toggle-theme' | 'open-settings';
}
