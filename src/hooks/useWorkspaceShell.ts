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

  // Manager Home prompt staging state (ready to plug into Gemini High-Thinking Chat in Prompt 3)
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [promptDraft, setPromptDraft] = useState<string>('');
  const [selectedPromptServices, setSelectedPromptServices] = useState<GoogleServiceId[]>([
    'maps',
    'calendar',
    'gmail',
  ]);
  const [highThinkingEnabled, setHighThinkingEnabled] = useState<boolean>(true);
  const [voicePreviewActive, setVoicePreviewActive] = useState<boolean>(false);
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
      title: 'Connected Services Hub Ready',
      detail: '13 Google services and 2 Live Grounding sources registered in Google Services Manager.',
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
          `${service.name} pre-selected in Manager Home. Type your request below to coordinate with ${service.name}.`
        );
        appendActivity({
          category: 'navigation',
          title: `Focused ${service.name} in Manager Home`,
          detail: `Pre-selected ${service.name} context from the Service Peek drawer.`,
          serviceIds: [serviceId],
        });
      }
    },
    [appendActivity]
  );

  const startNewSession = useCallback(() => {
    setSessionNumber((prev) => prev + 1);
    setPromptDraft('');
    setStagedSubmissionNotice(null);
    setVoicePreviewActive(false);
    setPeekServiceId(null);
    setActiveView('home');
    setIsMobileDrawerOpen(false);
    appendActivity({
      category: 'session',
      title: 'Started New Manager Session',
      detail: 'Cleared active prompt draft and reset workspace focus to Manager Home.',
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

  const stagePromptPreview = useCallback(() => {
    const trimmed = promptDraft.trim();
    if (!trimmed) {
      return;
    }
    setStagedSubmissionNotice(
      `Prompt staged for Session #${sessionNumber} (${
        highThinkingEnabled ? 'High Thinking on' : 'Standard mode'
      }). Live Gemini execution connects in Prompt 3.`
    );
    appendActivity({
      category: 'session',
      title: 'Prompt Staged in Manager Home',
      detail: trimmed.length > 96 ? `${trimmed.slice(0, 93)}...` : trimmed,
      serviceIds: selectedPromptServices,
    });
  }, [appendActivity, highThinkingEnabled, promptDraft, selectedPromptServices, sessionNumber]);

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
    voicePreviewActive,
    stagedSubmissionNotice,
    promptFocusSignal,
    routines,
    activityLog,
    setIsMobileDrawerOpen,
    setIsAppsLauncherOpen,
    setIsAccountMenuOpen,
    setIsSettingsOpen,
    setPromptDraft,
    setHighThinkingEnabled,
    setVoicePreviewActive,
    setStagedSubmissionNotice,
    toggleRailCollapsed,
    navigateTo,
    openServicePeek,
    closeServicePeek,
    askManagerAboutService,
    startNewSession,
    togglePromptServiceChip,
    applyStarterPrompt,
    stagePromptPreview,
    toggleRoutine,
    appendActivity,
  };
}

export type WorkspaceShellState = ReturnType<typeof useWorkspaceShell>;
