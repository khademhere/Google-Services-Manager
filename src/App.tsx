/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ServicesProvider, useServices } from './context/ServicesContext';
import { useTheme } from './hooks/useTheme';
import { useWorkspaceShell } from './hooks/useWorkspaceShell';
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

  const handleCommandAsPrompt = (text: string) => {
    shell.setPromptDraft(text);
    shell.setStagedSubmissionNotice(null);
    shell.navigateTo('home');
  };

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
        onNewSession={shell.startNewSession}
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
          onNewSession={shell.startNewSession}
          onOpenSettings={() => shell.setIsSettingsOpen(true)}
          onCloseMobile={() => shell.setIsMobileDrawerOpen(false)}
        />

        <main
          aria-label="Workspace content"
          className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--surface-canvas)]"
        >
          {shell.activeView === 'home' && (
            <ManagerHomeView
              promptDraft={shell.promptDraft}
              onPromptDraftChange={shell.setPromptDraft}
              selectedPromptServices={shell.selectedPromptServices}
              onTogglePromptServiceChip={shell.togglePromptServiceChip}
              highThinkingEnabled={shell.highThinkingEnabled}
              onToggleHighThinking={() => shell.setHighThinkingEnabled((prev) => !prev)}
              voicePreviewActive={shell.voicePreviewActive}
              onToggleVoicePreview={() => shell.setVoicePreviewActive((prev) => !prev)}
              stagedSubmissionNotice={shell.stagedSubmissionNotice}
              onDismissNotice={() => shell.setStagedSubmissionNotice(null)}
              onSubmitPromptPreview={shell.stagePromptPreview}
              onApplyStarter={shell.applyStarterPrompt}
              promptFocusSignal={shell.promptFocusSignal}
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
