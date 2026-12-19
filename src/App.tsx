/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import { ServicesProvider, useServices } from './context/ServicesContext';
import { useActivityHistory } from './hooks/useActivityHistory';
import { useManagerChat } from './hooks/useManagerChat';
import { useTheme } from './hooks/useTheme';
import { useWorkspaceShell } from './hooks/useWorkspaceShell';
import type { ActivityHistoryEntry, ChatImageAttachment } from './types/chat';
import type { GoogleServiceId, StarterPromptCard } from './types/workspace';
import {
  CLIENT_MAX_IMAGES,
  readFileAsImageAttachment,
} from './utils/chatStreamParser';
import {
  ActionConfirmationModal,
  type PendingConfirmationRequest,
} from './components/chat/ActionConfirmationModal';
import { TopAppBar } from './components/shell/TopAppBar';
import { NavigationRail } from './components/shell/NavigationRail';
import { SettingsDialog } from './components/shell/SettingsDialog';
import { ManagerHomeView } from './components/workspace/ManagerHomeView';
import { ConnectedServicesView } from './components/workspace/ConnectedServicesView';
import { ServicePeekDrawer } from './components/workspace/ServicePeekDrawer';
import { RoutinesView } from './components/workspace/RoutinesView';
import { ActivityLogView } from './components/workspace/ActivityLogView';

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

  const { recordAction } = useActivityHistory(mirrorActivityToShell);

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

  const chat = useManagerChat({
    highThinkingEnabled: shell.highThinkingEnabled,
    onChatActivity: handleChatActivity,
    onRecordAction: recordAction,
  });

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
    chat.resetChat();
    setAttachments([]);
    setAttachmentError(null);
    shell.startNewSession();
  }, [chat, shell]);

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
        onNewSession={handleNewSession}
        onOpenSettings={() => shell.setIsSettingsOpen(true)}
        onSubmitCommandAsPrompt={handleCommandAsPrompt}
      />

      {/* Main Shell Body: Collapsible Left Rail + Modular Workspace Viewport */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <NavigationRail
          activeView={shell.activeView}
          isCollapsed={shell.isRailCollapsed}
          isMobileOpen={shell.isMobileDrawerOpen}
          connectedCount={activeCount}
          totalCount={totalCount}
          onNavigate={shell.navigateTo}
          onNewSession={handleNewSession}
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
              onRecordActivity={recordAction}
            />
          )}

          {shell.activeView === 'services' && (
            <ConnectedServicesView onInspectService={shell.openServicePeek} />
          )}

          {shell.activeView === 'routines' && (
            <RoutinesView
              routines={shell.routines}
              onToggleRoutine={shell.toggleRoutine}
              onJumpHome={() => shell.navigateTo('home')}
            />
          )}

          {shell.activeView === 'activity' && (
            <ActivityLogView entries={shell.activityLog} />
          )}
        </main>
      </div>

      {/* Right-Side Service Peek Slide-Over Drawer */}
      <ServicePeekDrawer
        serviceId={shell.peekServiceId}
        onClose={shell.closeServicePeek}
        onAskManager={shell.askManagerAboutService}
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
      />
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
