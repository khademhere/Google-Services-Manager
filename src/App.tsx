/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ServicesProvider, useServices } from './context/ServicesContext';
import { useActivityHistory } from './hooks/useActivityHistory';
import { useLiveVoiceSession } from './hooks/useLiveVoiceSession';
import { useManagerChat } from './hooks/useManagerChat';
import { useSmartRoutines } from './hooks/useSmartRoutines';
import { useTheme } from './hooks/useTheme';
import { useWorkspaceShell } from './hooks/useWorkspaceShell';
import type { ActivityHistoryEntry, ChatImageAttachment, SmartRoutine } from './types/chat';
import type { GoogleServiceId, StarterPromptCard } from './types/workspace';
import {
  CLIENT_MAX_IMAGES,
  readFileAsImageAttachment,
} from './utils/chatStreamParser';
import { shouldIgnoreGlobalShortcut } from './utils/commandPalette';
import {
  ActionConfirmationModal,
  type PendingConfirmationRequest,
} from './components/chat/ActionConfirmationModal';
import { TopAppBar } from './components/shell/TopAppBar';
import { NavigationRail } from './components/shell/NavigationRail';
import { SettingsDialog } from './components/shell/SettingsDialog';
import { CommandPaletteModal } from './components/shell/CommandPaletteModal';
import { KeyboardShortcutsModal } from './components/shell/KeyboardShortcutsModal';
import { ManagerHomeView } from './components/workspace/ManagerHomeView';
import { ConnectedServicesView } from './components/workspace/ConnectedServicesView';
import { ServicePeekDrawer } from './components/workspace/ServicePeekDrawer';
import { RoutinesView } from './components/workspace/RoutinesView';
import { ActivityLogView } from './components/workspace/ActivityLogView';
import { RecentActivityDrawer } from './components/workspace/RecentActivityDrawer';
import { GeminiLiveOverlay } from './components/voice/GeminiLiveOverlay';
import { FloatingMiniVoiceBar } from './components/voice/FloatingMiniVoiceBar';

function WorkspaceShellContent({
  shell,
}: {
  shell: ReturnType<typeof useWorkspaceShell>;
}) {
  const { theme, setTheme, toggleTheme } = useTheme();
  const { activeCount, totalCount } = useServices();

  const [attachments, setAttachments] = useState<ChatImageAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmationRequest | null>(null);
  const [isConfirmSubmitting, setIsConfirmSubmitting] = useState<boolean>(false);
  const [isRecentActivityOpen, setIsRecentActivityOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);

  const {
    routines,
    createRoutine,
    updateRoutine,
    deleteRoutine,
    markRoutineRun,
    restoreStarterRoutines,
  } = useSmartRoutines();

  const mirrorActivityToShell = useCallback(
    (entry: ActivityHistoryEntry) => {
      shell.appendActivity({
        category: 'service',
        title: entry.actionLabel,
        detail: entry.detail,
        serviceIds:
          entry.serviceId === 'search'
            ? undefined
            : [entry.serviceId as GoogleServiceId],
      });
    },
    [shell.appendActivity]
  );

  const {
    activityHistory: activityEntries,
    recordAction,
    clearActivityHistory,
  } = useActivityHistory(mirrorActivityToShell);

  const handleChatActivity = useCallback(
    (title: string, detail: string, serviceIds?: StarterPromptCard['serviceIds']) => {
      shell.appendActivity({
        category: 'session',
        title,
        detail,
        serviceIds,
      });
    },
    [shell.appendActivity]
  );

  const handleRoutineTriggered = useCallback(
    (routine: SmartRoutine) => {
      markRoutineRun(routine.id);
    },
    [markRoutineRun]
  );

  const chat = useManagerChat({
    highThinkingEnabled: shell.highThinkingEnabled,
    routines,
    pinnedServices: shell.selectedPromptServices,
    onRoutineTriggered: handleRoutineTriggered,
    onChatActivity: handleChatActivity,
    onRecordAction: recordAction,
  });

  const existingSessionIds = useMemo(
    () => new Set(chat.sessions.map((s) => s.id)),
    [chat.sessions]
  );

  const handleVoiceActivity = useCallback(
    (title: string, detail: string) => {
      shell.appendActivity({
        category: 'session',
        title,
        detail,
      });
    },
    [shell.appendActivity]
  );

  const handleStandardVoiceSend = useCallback(
    async (spokenText: string) => {
      shell.navigateTo('home');
      return chat.sendMessage(spokenText, [], shell.selectedPromptServices, {
        source: 'voice',
      });
    },
    [chat, shell]
  );

  const voice = useLiveVoiceSession({
    messages: chat.messages,
    routines,
    sessionContextSummary: chat.sessionContextSnapshot.compactSummary,
    activeSessionId: chat.sessionId,
    activeSessionTitle: chat.activeSession.title,
    onSyncVoiceTurn: chat.syncVoiceTurn,
    onSendStandardMessage: handleStandardVoiceSend,
    onRecordAction: recordAction,
    onVoiceActivity: handleVoiceActivity,
  });

  const handleRecordCardActivity = useCallback(
    (entry: {
      serviceId: GoogleServiceId;
      actionLabel: string;
      status: 'completed' | 'draft' | 'paused' | 'error';
      detail: string;
      url?: string;
    }) => {
      recordAction({
        ...entry,
        source: 'chat',
        sessionId: chat.sessionId,
        sessionTitle: chat.activeSession.title,
      });
    },
    [chat.activeSession.title, chat.sessionId, recordAction]
  );

  const handleRunRoutine = useCallback(
    (routine: SmartRoutine) => {
      shell.setPromptDraft('');
      shell.setStagedSubmissionNotice(null);
      shell.navigateTo('home');
      setAttachments([]);
      setAttachmentError(null);
      void chat.runRoutine(routine);
    },
    [chat, shell]
  );

  const handleSelectSession = useCallback(
    (sessionId: string) => {
      chat.selectSession(sessionId);
      shell.navigateTo('home');
    },
    [chat, shell]
  );

  const handleViewInChat = useCallback(
    (sessionId?: string) => {
      if (sessionId) {
        chat.selectSession(sessionId);
      }
      shell.navigateTo('home');
    },
    [chat, shell]
  );

  const handleRequestConfirmation = useCallback(
    (request: PendingConfirmationRequest) => {
      setPendingConfirmation({
        ...request,
        onConfirm: async () => {
          setIsConfirmSubmitting(true);
          try {
            await request.onConfirm();
          } finally {
            setIsConfirmSubmitting(false);
            setPendingConfirmation(null);
          }
        },
        onSignInAndRun: request.onSignInAndRun
          ? async () => {
              setIsConfirmSubmitting(true);
              try {
                await request.onSignInAndRun?.();
              } finally {
                setIsConfirmSubmitting(false);
                setPendingConfirmation(null);
              }
            }
          : undefined,
      });
    },
    []
  );

  const handleAddImageFiles = useCallback(
    async (files: File[]) => {
      setAttachmentError(null);
      const remainingSlots = CLIENT_MAX_IMAGES - attachments.length;
      if (remainingSlots <= 0) {
        setAttachmentError(`You can attach up to ${CLIENT_MAX_IMAGES} images per message.`);
        return;
      }

      const filesToProcess = files.slice(0, remainingSlots);
      const added: ChatImageAttachment[] = [];
      let firstError: string | null = null;

      for (const file of filesToProcess) {
        try {
          const parsed = await readFileAsImageAttachment(file);
          added.push(parsed);
        } catch (err) {
          if (!firstError) {
            firstError = err instanceof Error ? err.message : 'Could not attach image.';
          }
        }
      }

      if (files.length > remainingSlots && !firstError) {
        firstError = `Attached the first ${remainingSlots} image${
          remainingSlots > 1 ? 's' : ''
        } (maximum ${CLIENT_MAX_IMAGES} per message).`;
      }

      if (added.length > 0) {
        setAttachments((prev) => [...prev, ...added].slice(0, CLIENT_MAX_IMAGES));
      }
      if (firstError) {
        setAttachmentError(firstError);
      }
    },
    [attachments.length]
  );

  const handleRemoveAttachment = useCallback((attachmentId: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== attachmentId));
    setAttachmentError(null);
  }, []);

  const handleSendPrompt = useCallback(() => {
    const trimmed = shell.promptDraft.trim();
    if (!trimmed && attachments.length === 0) return;

    const currentAttachments = attachments;
    const currentFocused = shell.selectedPromptServices;

    shell.setPromptDraft('');
    shell.setStagedSubmissionNotice(null);
    setAttachments([]);
    setAttachmentError(null);

    void chat.sendMessage(trimmed, currentAttachments, currentFocused);
  }, [attachments, chat, shell]);

  const handleSendStarter = useCallback(
    (starter: StarterPromptCard) => {
      shell.setPromptDraft('');
      shell.setStagedSubmissionNotice(null);
      shell.setSelectedPromptServices(starter.serviceIds);
      shell.navigateTo('home');
      setAttachments([]);
      setAttachmentError(null);
      void chat.sendMessage(starter.promptText, [], starter.serviceIds);
    },
    [chat, shell]
  );

  const handleNewSession = useCallback(() => {
    voice.endSession(true);
    chat.resetChat();
    setAttachments([]);
    setAttachmentError(null);
    shell.startNewSession();
  }, [chat, shell, voice]);

  const handleCommandAsPrompt = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      shell.setPromptDraft('');
      shell.setStagedSubmissionNotice(null);
      shell.navigateTo('home');
      setAttachments([]);
      setAttachmentError(null);
      void chat.sendMessage(trimmed, [], shell.selectedPromptServices);
    },
    [chat, shell]
  );

  // Global Power-User Keyboard Shortcuts (strictly ignored when typing inside editable inputs)
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const keyLower = event.key.toLowerCase();
      const hasModifier = event.ctrlKey || event.metaKey;

      // Ctrl+K / Cmd+K toggles Command Palette from anywhere
      if (hasModifier && keyLower === 'k') {
        event.preventDefault();
        setIsShortcutsOpen(false);
        shell.setIsAppsLauncherOpen(false);
        shell.setIsAccountMenuOpen(false);
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      // Esc dismisses active modals/drawers in clean priority order
      if (event.key === 'Escape') {
        if (isCommandPaletteOpen) {
          event.preventDefault();
          setIsCommandPaletteOpen(false);
          return;
        }
        if (isShortcutsOpen) {
          event.preventDefault();
          setIsShortcutsOpen(false);
          return;
        }
        if (isRecentActivityOpen) {
          event.preventDefault();
          setIsRecentActivityOpen(false);
          return;
        }
        if (shell.isSettingsOpen) {
          event.preventDefault();
          shell.setIsSettingsOpen(false);
          return;
        }
        if (shell.peekServiceId) {
          event.preventDefault();
          shell.closeServicePeek();
          return;
        }
        return;
      }

      // Do not trigger global shortcuts while typing in inputs/textareas or inside open modals
      if (
        shouldIgnoreGlobalShortcut(event.target as HTMLElement | null) ||
        isCommandPaletteOpen ||
        Boolean(pendingConfirmation)
      ) {
        return;
      }

      // Ctrl+Shift+N / Cmd+Shift+N: New Session
      if (hasModifier && event.shiftKey && keyLower === 'n') {
        event.preventDefault();
        handleNewSession();
        return;
      }

      // Ctrl+Shift+V / Cmd+Shift+V: Launch / Toggle Live Voice Mode
      if (hasModifier && event.shiftKey && keyLower === 'v') {
        event.preventDefault();
        voice.openOrToggleVoice();
        return;
      }

      // Single-key shortcuts (no Ctrl/Meta/Alt held)
      if (!hasModifier && !event.altKey) {
        if (event.key === '/') {
          event.preventDefault();
          setIsShortcutsOpen(false);
          shell.focusPromptBar();
          return;
        }
        if (event.key === '?') {
          event.preventDefault();
          setIsShortcutsOpen((prev) => !prev);
          return;
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    handleNewSession,
    isCommandPaletteOpen,
    isRecentActivityOpen,
    isShortcutsOpen,
    pendingConfirmation,
    shell,
    voice,
  ]);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--surface-canvas)] text-[var(--text-primary)] transition-colors duration-200">
      {/* Google Workspace Style Top App Bar */}
      <TopAppBar
        theme={theme}
        onToggleTheme={toggleTheme}
        isRailCollapsed={shell.isRailCollapsed}
        onToggleRail={shell.toggleRailCollapsed}
        onToggleMobileDrawer={() => shell.setIsMobileDrawerOpen((prev) => !prev)}
        isAppsLauncherOpen={shell.isAppsLauncherOpen}
        onSetAppsLauncherOpen={shell.setIsAppsLauncherOpen}
        isAccountMenuOpen={shell.isAccountMenuOpen}
        onSetAccountMenuOpen={shell.setIsAccountMenuOpen}
        onNavigate={shell.navigateTo}
        onInspectService={shell.openServicePeek}
        onOpenSettings={() => shell.setIsSettingsOpen(true)}
        onOpenCommandPalette={() => {
          setIsShortcutsOpen(false);
          setIsCommandPaletteOpen(true);
        }}
        isVoiceOpen={voice.isSessionOpen}
        isVoiceActive={voice.isLiveActive}
        onStartOrToggleVoice={voice.openOrToggleVoice}
        isRecentActivityOpen={isRecentActivityOpen}
        recentActivityCount={activityEntries.length}
        onToggleRecentActivity={() => setIsRecentActivityOpen((prev) => !prev)}
      />

      {/* Main Shell Body: Collapsible Left Rail + Modular Workspace Viewport */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavigationRail
          activeView={shell.activeView}
          isCollapsed={shell.isRailCollapsed}
          isMobileOpen={shell.isMobileDrawerOpen}
          connectedCount={activeCount}
          totalCount={totalCount}
          sessions={chat.sessions}
          activeSessionId={chat.sessionId}
          onNavigate={shell.navigateTo}
          onNewSession={handleNewSession}
          onSelectSession={handleSelectSession}
          onRenameSession={chat.renameSession}
          onDeleteSession={chat.deleteSession}
          onOpenSettings={() => shell.setIsSettingsOpen(true)}
          onCloseMobile={() => shell.setIsMobileDrawerOpen(false)}
        />

        <main
          aria-label="Workspace content"
          className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--surface-canvas)]"
        >
          {shell.activeView === 'home' && (
            <ManagerHomeView
              messages={chat.messages}
              isStreaming={chat.isStreaming}
              activeRoutineName={chat.activeRoutineName}
              promptDraft={shell.promptDraft}
              onPromptDraftChange={shell.setPromptDraft}
              selectedPromptServices={shell.selectedPromptServices}
              onTogglePromptServiceChip={shell.togglePromptServiceChip}
              highThinkingEnabled={shell.highThinkingEnabled}
              onToggleHighThinking={() => shell.setHighThinkingEnabled((prev) => !prev)}
              attachments={attachments}
              onAddImageFiles={(files) => void handleAddImageFiles(files)}
              onRemoveAttachment={handleRemoveAttachment}
              attachmentError={attachmentError}
              onDismissAttachmentError={() => setAttachmentError(null)}
              statusNotice={shell.stagedSubmissionNotice}
              onDismissNotice={() => shell.setStagedSubmissionNotice(null)}
              onSendMessage={handleSendPrompt}
              onStopStreaming={chat.stopStreaming}
              onRegenerateMessage={(id) => void chat.regenerateMessage(id)}
              onSendStarter={handleSendStarter}
              promptFocusSignal={shell.promptFocusSignal}
              onRequestConfirmation={handleRequestConfirmation}
              onRecordActivity={handleRecordCardActivity}
              sessionTitle={chat.activeSession.title}
              sessionContext={chat.sessionContextSnapshot}
              onInspectService={shell.openServicePeek}
              isVoiceOpen={voice.isSessionOpen}
              isVoiceActive={voice.isLiveActive}
              miniVoiceBar={
                voice.viewMode === 'mini' ? (
                  <FloatingMiniVoiceBar
                    mode={voice.mode}
                    status={voice.status}
                    actingServiceLabel={voice.actingServiceLabel}
                    isMuted={voice.isMuted}
                    latestCaption={voice.captions[voice.captions.length - 1]}
                    inputLevelRef={voice.inputLevelRef}
                    outputLevelRef={voice.outputLevelRef}
                    placement="inline"
                    onToggleMute={voice.toggleMute}
                    onTriggerStandardDictation={voice.triggerStandardDictation}
                    onExpand={voice.expandToOverlay}
                    onEnd={() => voice.endSession(true)}
                  />
                ) : null
              }
              onStartOrToggleVoice={voice.openOrToggleVoice}
            />
          )}

          {shell.activeView === 'services' && (
            <ConnectedServicesView onInspectService={shell.openServicePeek} />
          )}

          {shell.activeView === 'routines' && (
            <RoutinesView
              routines={routines}
              isRunningTurn={chat.isStreaming}
              activeRoutineName={chat.activeRoutineName}
              onRunRoutine={handleRunRoutine}
              onCreateRoutine={createRoutine}
              onUpdateRoutine={updateRoutine}
              onDeleteRoutine={deleteRoutine}
              onRestoreStarters={restoreStarterRoutines}
            />
          )}

          {shell.activeView === 'activity' && (
            <ActivityLogView
              entries={activityEntries}
              existingSessionIds={existingSessionIds}
              onViewInChat={handleViewInChat}
              onClearLog={clearActivityHistory}
            />
          )}

          {/* Minimized Floating Mini Voice Bar centered inside main pane on non-Home tabs */}
          {voice.viewMode === 'mini' && shell.activeView !== 'home' && (
            <FloatingMiniVoiceBar
              mode={voice.mode}
              status={voice.status}
              actingServiceLabel={voice.actingServiceLabel}
              isMuted={voice.isMuted}
              latestCaption={voice.captions[voice.captions.length - 1]}
              inputLevelRef={voice.inputLevelRef}
              outputLevelRef={voice.outputLevelRef}
              placement="floating"
              onToggleMute={voice.toggleMute}
              onTriggerStandardDictation={voice.triggerStandardDictation}
              onExpand={voice.expandToOverlay}
              onEnd={() => voice.endSession(true)}
            />
          )}
        </main>
      </div>

      {/* Right-Side Service Peek Slide-Over Drawer */}
      <ServicePeekDrawer
        serviceId={shell.peekServiceId}
        onClose={shell.closeServicePeek}
        onAskManager={shell.askManagerAboutService}
      />

      {/* Compact Recent Activity Quick Slide-Over Drawer */}
      <RecentActivityDrawer
        isOpen={isRecentActivityOpen}
        entries={activityEntries}
        onClose={() => setIsRecentActivityOpen(false)}
        onViewInChat={handleViewInChat}
        onOpenFullLog={() => shell.navigateTo('activity')}
      />

      {/* Material 3 Action Confirmation Dialog (Mandatory before Workspace Writes) */}
      <ActionConfirmationModal
        request={pendingConfirmation}
        isSubmitting={isConfirmSubmitting}
        onClose={() => {
          if (!isConfirmSubmitting) setPendingConfirmation(null);
        }}
      />

      {/* Material 3 Settings Modal */}
      <SettingsDialog
        isOpen={shell.isSettingsOpen}
        onClose={() => shell.setIsSettingsOpen(false)}
        theme={theme}
        onSetTheme={setTheme}
        isRailCollapsed={shell.isRailCollapsed}
        onToggleRail={shell.toggleRailCollapsed}
        highThinkingEnabled={shell.highThinkingEnabled}
        onToggleHighThinking={() => shell.setHighThinkingEnabled((prev) => !prev)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
      />

      {/* Global Floating Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        activeView={shell.activeView}
        theme={theme}
        highThinkingEnabled={shell.highThinkingEnabled}
        isVoiceOpen={voice.isSessionOpen}
        routines={routines}
        sessions={chat.sessions}
        activeSessionId={chat.sessionId}
        onNavigate={shell.navigateTo}
        onInspectService={shell.openServicePeek}
        onRunRoutine={handleRunRoutine}
        onSelectSession={handleSelectSession}
        onNewSession={handleNewSession}
        onToggleTheme={toggleTheme}
        onToggleHighThinking={() => shell.setHighThinkingEnabled((prev) => !prev)}
        onStartOrToggleVoice={voice.openOrToggleVoice}
        onOpenSettings={() => shell.setIsSettingsOpen(true)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onAskManager={handleCommandAsPrompt}
      />

      {/* Compact Keyboard Shortcuts Reference Modal (?) */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* Full-Screen Gemini Live Voice Overlay */}
      {voice.viewMode === 'overlay' && (
        <GeminiLiveOverlay
          mode={voice.mode}
          status={voice.status}
          actingServiceLabel={voice.actingServiceLabel}
          isMuted={voice.isMuted}
          captionsEnabled={voice.captionsEnabled}
          captions={voice.captions}
          voicePreset={voice.voicePreset}
          fallbackNotice={voice.fallbackNotice}
          micPermissionError={voice.micPermissionError}
          standardSpeakReplies={voice.standardSpeakReplies}
          standardInterimTranscript={voice.standardInterimTranscript}
          inputLevelRef={voice.inputLevelRef}
          outputLevelRef={voice.outputLevelRef}
          onToggleMute={voice.toggleMute}
          onToggleCaptions={() => voice.setCaptionsEnabled((prev) => !prev)}
          onSelectVoicePreset={voice.setVoicePreset}
          onToggleStandardSpeak={() => voice.setStandardSpeakReplies((prev) => !prev)}
          onTriggerStandardDictation={voice.triggerStandardDictation}
          onSwitchToStandardVoice={() =>
            voice.activateStandardFallback(
              'Switched to Standard Voice mode — tap the mic button to speak'
            )
          }
          onRetryLive={() => void voice.startLiveSession()}
          onDismissFallbackNotice={voice.dismissFallbackNotice}
          onMinimize={voice.minimizeToMiniBar}
          onEnd={() => voice.endSession(true)}
        />
      )}
    </div>
  );
}

export default function App() {
  const shell = useWorkspaceShell();

  return (
    <ServicesProvider
      onServiceActivity={(title, detail, serviceIds) => {
        shell.appendActivity({
          category: 'service',
          title,
          detail,
          serviceIds,
        });
      }}
    >
      <WorkspaceShellContent shell={shell} />
    </ServicesProvider>
  );
}
