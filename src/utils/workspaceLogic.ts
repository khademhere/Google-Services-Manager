import {
  CommandPaletteItem,
  GoogleServiceId,
  GoogleServiceItem,
  NavigationViewMeta,
  ServiceCategory,
  ServiceConnectionStatus,
  ThemeMode,
} from '../types/workspace';

export function resolveInitialTheme(storedValue: string | null | undefined): ThemeMode {
  if (storedValue === 'dark') {
    return 'dark';
  }
  return 'light';
}

export function toggleServiceId(
  currentIds: readonly GoogleServiceId[],
  serviceId: GoogleServiceId
): GoogleServiceId[] {
  if (currentIds.includes(serviceId)) {
    return currentIds.filter((id) => id !== serviceId);
  }
  return [...currentIds, serviceId];
}

export function computeServiceStatus(
  service: Pick<GoogleServiceItem, 'requiresWorkspaceOAuth'>,
  isEnabled: boolean,
  isWorkspaceConnected: boolean
): ServiceConnectionStatus {
  if (!isEnabled) {
    return 'paused';
  }
  if (service.requiresWorkspaceOAuth && isWorkspaceConnected) {
    return 'connected';
  }
  return 'ready';
}

export function filterServices(
  services: readonly GoogleServiceItem[],
  category: ServiceCategory,
  searchQuery: string
): GoogleServiceItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  return services.filter((service) => {
    const matchesCategory = category === 'all' || service.category === category;
    if (!matchesCategory) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      service.name.toLowerCase().includes(normalizedQuery) ||
      service.shortName.toLowerCase().includes(normalizedQuery) ||
      service.summary.toLowerCase().includes(normalizedQuery) ||
      service.categoryLabel.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function buildCommandPaletteItems(
  query: string,
  services: readonly GoogleServiceItem[],
  views: readonly NavigationViewMeta[]
): CommandPaletteItem[] {
  const normalized = query.trim().toLowerCase();

  const viewItems: CommandPaletteItem[] = views.map((view) => ({
    id: `view:${view.id}`,
    type: 'view',
    label: view.label,
    subtitle: view.description,
    targetView: view.id,
  }));

  const serviceItems: CommandPaletteItem[] = services.map((service) => ({
    id: `service:${service.id}`,
    type: 'service',
    label: service.name,
    subtitle: service.summary,
    serviceId: service.id,
  }));

  const quickActions: CommandPaletteItem[] = [
    {
      id: 'action:new-session',
      type: 'action',
      label: 'New Manager Session',
      subtitle: 'Start a clean workspace prompt thread on Manager Home',
      actionId: 'new-session',
    },
    {
      id: 'action:toggle-theme',
      type: 'action',
      label: 'Toggle Light / Dark Theme',
      subtitle: 'Switch between Google Workspace Light and Gemini Dark surfaces',
      actionId: 'toggle-theme',
    },
    {
      id: 'action:open-settings',
      type: 'action',
      label: 'Workspace Settings',
      subtitle: 'Configure theme, rail behavior, and Gemini Manager defaults',
      actionId: 'open-settings',
    },
  ];

  const allItems = [...viewItems, ...serviceItems, ...quickActions];
  if (!normalized) {
    return [...viewItems, ...serviceItems.slice(0, 6), ...quickActions.slice(0, 2)];
  }

  return allItems.filter(
    (item) =>
      item.label.toLowerCase().includes(normalized) ||
      item.subtitle.toLowerCase().includes(normalized) ||
      item.type.includes(normalized)
  );
}

export function countEnabledServices(
  services: readonly GoogleServiceItem[],
  enabledIds: readonly GoogleServiceId[]
): number {
  const enabledSet = new Set(enabledIds);
  return services.reduce((count, svc) => (enabledSet.has(svc.id) ? count + 1 : count), 0);
}

export function formatRelativeDate(isoString?: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
