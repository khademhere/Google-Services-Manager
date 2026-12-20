import { useCallback, useState } from 'react';
import { DEFAULT_ROUTINES, GOOGLE_SERVICES } from '../data/googleServices';
import {
  GoogleServiceId,
  RoutineTemplate,
  ShellActivityEntry,
  StarterPromptCard,
  WorkspaceViewId,
} from '../types/workspace';
import { toggleServiceId } from '../utils/workspaceLogic';

const RAIL_STORAGE_KEY = 'gsm_rail_collapsed';

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function useWorkspaceShell() {
  const [activeView, setActiveView] = useState<WorkspaceViewId>('home');
  const [isRailCollapsed, setIsRailCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    try {
      return window.localStorage.getItem(RAIL_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isAppsLauncherOpen, setIsAppsLauncherOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Service Peek slide-over drawer state
  const [peekServiceId, setPeekServiceId] = useState<GoogleServiceId | null>(null);

  // Manager Home prompt state synced with live Gemini chat
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [promptDraft, setPromptDraft] = useState<string>('');
  const [selectedPromptServices, setSelectedPromptServices] = useState<GoogleServiceId[]>([]);
  const [highThinkingEnabled, setHighThinkingEnabled] = useState<boolean>(true);
  const [stagedSubmissionNotice, setStagedSubmissionNotice] = useState<string | null>(null);
  const [promptFocusSignal, setPromptFocusSignal] = useState<number>(0);

  // Routines preview state
  const [routines, setRoutines] = useState<RoutineTemplate[]>(DEFAULT_ROUTINES);

  // Local shell activity log entries
  const [activityLog, setActivityLog] = useState<ShellActivityEntry[]>([
    {
      id: 'init-workspace',
      timestamp: 'Ready',
      category: 'session',
      title: 'Google Services Manager Ready',
      detail:
        'Live Gemini Manager chat, High Thinking mode, image analysis, and 13 Google services are active.',
      serviceIds: ['gmail', 'calendar', 'meet', 'drive', 'docs', 'maps'],
    },
  ]);

  const appendActivity = useCallback(
    (entry: Omit<ShellActivityEntry, 'id' | 'timestamp'>) => {
      const now = new Date();
      setActivityLog((prev) => [
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: formatClockTime(now),
        },
        ...prev.slice(0, 29),
      ]);
    },
    []
  );

  const toggleRailCollapsed = useCallback(() => {
    setIsRailCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(RAIL_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const navigateTo = useCallback((view: WorkspaceViewId) => {
    setActiveView(view);
    setIsMobileDrawerOpen(false);
    setIsAppsLauncherOpen(false);
    setIsAccountMenuOpen(false);
  }, []);

  const openServicePeek = useCallback((serviceId: GoogleServiceId) => {
    setIsAppsLauncherOpen(false);
    setIsAccountMenuOpen(false);
    setIsMobileDrawerOpen(false);
    setPeekServiceId(serviceId);
  }, []);

  const closeServicePeek = useCallback(() => {
    setPeekServiceId(null);
  }, []);

  const focusPromptBar = useCallback(() => {
    setIsMobileDrawerOpen(false);
    setIsAppsLauncherOpen(false);
    setIsAccountMenuOpen(false);
    setActiveView('home');
    setPromptFocusSignal((n) => n + 1);
  }, []);

  const askManagerAboutService = useCallback(
    (serviceId: GoogleServiceId) => {
      const service = GOOGLE_SERVICES.find((s) => s.id === serviceId);
      setPeekServiceId(null);
      setIsAppsLauncherOpen(false);
      setSelectedPromptServices((prev) =>
        prev.includes(serviceId) ? prev : [serviceId, ...prev]
      );
      setActiveView('home');
      setPromptFocusSignal((n) => n + 1);
      if (service) {
        setStagedSubmissionNotice(
          `Pinned @${service.shortName} in Manager Home — ask your question below.`
        );
        appendActivity({
          category: 'navigation',
          title: `Focused ${service.name} in Manager Home`,
          detail: `Pinned @${service.shortName} focus tag from the Service Peek drawer.`,
          serviceIds: [serviceId],
        });
      }
    },
    [appendActivity]
  );

  const startNewSession = useCallback(() => {
    setSessionNumber((prev) => prev + 1);
    setPromptDraft('');
    setSelectedPromptServices([]);
    setStagedSubmissionNotice(null);
    setPeekServiceId(null);
    setActiveView('home');
    setIsMobileDrawerOpen(false);
    setPromptFocusSignal((n) => n + 1);
    appendActivity({
      category: 'session',
      title: 'Started New Manager Session',
      detail: 'Reset conversation thread and cleared active focus tags in Manager Home.',
    });
  }, [appendActivity]);

  const togglePromptServiceChip = useCallback((serviceId: GoogleServiceId) => {
    setSelectedPromptServices((prev) => toggleServiceId(prev, serviceId));
  }, []);

  const applyStarterPrompt = useCallback((starter: StarterPromptCard) => {
    setPromptDraft(starter.promptText);
    setSelectedPromptServices(starter.serviceIds);
    setStagedSubmissionNotice(null);
    setActiveView('home');
  }, []);

  const toggleRoutine = useCallback((routineId: string) => {
    setRoutines((prev) =>
      prev.map((item) => (item.id === routineId ? { ...item, enabled: !item.enabled } : item))
    );
  }, []);

  return {
    activeView,
    isRailCollapsed,
    isMobileDrawerOpen,
    isAppsLauncherOpen,
    isAccountMenuOpen,
    isSettingsOpen,
    peekServiceId,
    sessionNumber,
    promptDraft,
    selectedPromptServices,
    highThinkingEnabled,
    stagedSubmissionNotice,
    promptFocusSignal,
    routines,
    activityLog,
    setIsMobileDrawerOpen,
    setIsAppsLauncherOpen,
    setIsAccountMenuOpen,
    setIsSettingsOpen,
    setPromptDraft,
    setSelectedPromptServices,
    setHighThinkingEnabled,
    setStagedSubmissionNotice,
    toggleRailCollapsed,
    navigateTo,
    openServicePeek,
    closeServicePeek,
    focusPromptBar,
    askManagerAboutService,
    startNewSession,
    togglePromptServiceChip,
    applyStarterPrompt,
    toggleRoutine,
    appendActivity,
  };
}

export type WorkspaceShellState = ReturnType<typeof useWorkspaceShell>;
