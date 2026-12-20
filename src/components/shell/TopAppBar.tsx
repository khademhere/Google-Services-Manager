import React, { useRef } from 'react';
import { AudioLines, History, Menu, Moon, Search, Sun } from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import { GoogleServiceId, ThemeMode, WorkspaceViewId } from '../../types/workspace';
import { GeminiSparkleIcon, GoogleNineDotIcon } from '../icons/GoogleServiceIcons';
import { AppsLauncherPopover } from './AppsLauncherPopover';
import { AccountMenuPopover } from './AccountMenuPopover';

interface TopAppBarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  isRailCollapsed: boolean;
  onToggleRail: () => void;
  onToggleMobileDrawer: () => void;
  isAppsLauncherOpen: boolean;
  onSetAppsLauncherOpen: (open: boolean) => void;
  isAccountMenuOpen: boolean;
  onSetAccountMenuOpen: (open: boolean) => void;
  onNavigate: (view: WorkspaceViewId) => void;
  onInspectService: (serviceId: GoogleServiceId) => void;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  isVoiceOpen?: boolean;
  isVoiceActive?: boolean;
  onStartOrToggleVoice?: () => void;
  isRecentActivityOpen?: boolean;
  recentActivityCount?: number;
  onToggleRecentActivity?: () => void;
}

export const TopAppBar: React.FC<TopAppBarProps> = ({
  theme,
  onToggleTheme,
  isRailCollapsed,
  onToggleRail,
  onToggleMobileDrawer,
  isAppsLauncherOpen,
  onSetAppsLauncherOpen,
  isAccountMenuOpen,
  onSetAccountMenuOpen,
  onNavigate,
  onInspectService,
  onOpenSettings,
  onOpenCommandPalette,
  isVoiceOpen = false,
  isVoiceActive = false,
  onStartOrToggleVoice,
  isRecentActivityOpen = false,
  recentActivityCount = 0,
  onToggleRecentActivity,
}) => {
  const { activeCount, totalCount, isWorkspaceConnected, user } = useServices();

  const appsButtonRef = useRef<HTMLButtonElement | null>(null);
  const accountButtonRef = useRef<HTMLButtonElement | null>(null);

  const avatarInitial = (user?.displayName || user?.email || 'G')[0].toUpperCase();
  const statusPillLabel = isWorkspaceConnected
    ? `${activeCount}/${totalCount} Connected`
    : `${activeCount}/${totalCount} Services Active`;

  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 transition-colors duration-200 sm:gap-3 sm:px-4">
      {/* Left Zone: Menu Toggle + Brand Lockup */}
      <div className="flex min-w-0 items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={onToggleMobileDrawer}
          aria-label="Open navigation menu"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] md:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleRail}
          aria-label={isRailCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
          aria-expanded={!isRailCollapsed}
          className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] md:inline-flex"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="group flex min-w-0 items-center gap-2 rounded-full py-1.5 pl-1 pr-2 text-left transition-colors duration-150 hover:bg-[var(--surface-tonal)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:gap-2.5 sm:pr-3"
        >
          <GeminiSparkleIcon size={24} animated idSuffix="topbar" className="shrink-0" />
          <span className="font-display whitespace-nowrap text-[16px] font-medium tracking-[-0.015em] text-[var(--text-primary)] sm:text-[17px]">
            <span className="hidden sm:inline">Google Services Manager</span>
            <span className="sm:hidden">Manager</span>
          </span>
        </button>
      </div>

      {/* Center Zone: Pill Global Command Palette Trigger (md+) */}
      <div className="hidden max-w-[540px] flex-1 md:block">
        <button
          type="button"
          onClick={() => {
            onSetAppsLauncherOpen(false);
            onSetAccountMenuOpen(false);
            onOpenCommandPalette();
          }}
          aria-label="Open Command Palette (Ctrl+K)"
          className="flex h-11 w-full items-center justify-between gap-2.5 rounded-full border border-transparent bg-[var(--surface-tonal)] px-4 text-left transition-all duration-200 hover:border-[var(--border-hairline)] hover:bg-[var(--surface-pill)] active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Search
              className="h-[18px] w-[18px] shrink-0 text-[var(--text-secondary)]"
              aria-hidden="true"
            />
            <span className="truncate text-sm text-[var(--text-muted)]">
              Ask Manager or jump to a Google service...
            </span>
          </span>
          <kbd className="hidden shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-muted)] lg:inline-block">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Right Zone: Mobile Command Trigger, Service Status Pill, Voice, Activity, Theme, 9-Dot, Avatar */}
      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
        {/* Compact Command Palette Trigger for Mobile / Small Tablets */}
        <button
          type="button"
          onClick={() => {
            onSetAppsLauncherOpen(false);
            onSetAccountMenuOpen(false);
            onOpenCommandPalette();
          }}
          aria-label="Open Command Palette"
          title="Command Palette (Ctrl+K)"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:h-10 sm:w-10 md:hidden"
        >
          <Search className="h-[19px] w-[19px]" aria-hidden="true" />
        </button>

        {/* Synced AI & Connected Services Status Pill */}
        <button
          type="button"
          onClick={() => onNavigate('services')}
          title={
            isWorkspaceConnected
              ? `Google Workspace connected · ${activeCount} of ${totalCount} services active`
              : `${activeCount} of ${totalCount} services active for Manager`
          }
          className="hidden h-9 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition-all duration-150 hover:bg-[var(--surface-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:inline-flex"
        >
          <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
            <span
              className={`animate-soft-pulse absolute inline-flex h-full w-full rounded-full ${
                isWorkspaceConnected ? 'bg-[#34A853]/55' : 'bg-[#4285F4]/45'
              }`}
            />
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                isWorkspaceConnected ? 'bg-[#34A853]' : 'bg-[#4285F4]'
              }`}
            />
          </span>
          <span className="tabular-nums">{statusPillLabel}</span>
        </button>

        {/* Subtle Quick-Voice Entry Icon Button */}
        <button
          type="button"
          onClick={onStartOrToggleVoice}
          aria-label={
            isVoiceOpen ? 'Focus active Live Voice session' : 'Talk to Manager with Live Voice'
          }
          aria-pressed={isVoiceOpen}
          title={isVoiceOpen ? 'Live Voice session open' : 'Talk to Manager (Ctrl+Shift+V)'}
          className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
            isVoiceOpen
              ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]'
          }`}
        >
          <AudioLines className="h-[19px] w-[19px]" aria-hidden="true" />
          {isVoiceActive && (
            <span
              aria-hidden="true"
              className="animate-soft-pulse absolute right-2 top-2 h-2 w-2 rounded-full bg-[#34A853]"
            />
          )}
        </button>

        {/* Compact Recent Activity Drawer Button */}
        {onToggleRecentActivity && (
          <button
            type="button"
            onClick={() => {
              onSetAppsLauncherOpen(false);
              onSetAccountMenuOpen(false);
              onToggleRecentActivity();
            }}
            aria-label="Open recent activity"
            aria-expanded={isRecentActivityOpen}
            title="Recent activity"
            className={`relative hidden h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:inline-flex ${
              isRecentActivityOpen
                ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]'
            }`}
          >
            <History className="h-[19px] w-[19px]" aria-hidden="true" />
            {recentActivityCount > 0 && !isRecentActivityOpen && (
              <span
                aria-hidden="true"
                className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--google-blue)]"
              />
            )}
          </button>
        )}

        {/* Light / Dark Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          {theme === 'dark' ? (
            <Sun className="h-[19px] w-[19px]" aria-hidden="true" />
          ) : (
            <Moon className="h-[19px] w-[19px]" aria-hidden="true" />
          )}
        </button>

        {/* Classic Google 9-Dot Apps Launcher */}
        <button
          ref={appsButtonRef}
          type="button"
          onClick={() => {
            onSetAccountMenuOpen(false);
            onSetAppsLauncherOpen(!isAppsLauncherOpen);
          }}
          aria-label="Google apps"
          aria-expanded={isAppsLauncherOpen}
          aria-haspopup="dialog"
          title="Google apps"
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
            isAppsLauncherOpen
              ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]'
          }`}
        >
          <GoogleNineDotIcon size={20} />
        </button>

        {/* User Profile Avatar Button */}
        <button
          ref={accountButtonRef}
          type="button"
          onClick={() => {
            onSetAppsLauncherOpen(false);
            onSetAccountMenuOpen(!isAccountMenuOpen);
          }}
          aria-label="Account menu"
          aria-expanded={isAccountMenuOpen}
          aria-haspopup="dialog"
          title={isWorkspaceConnected && user?.email ? user.email : 'Workspace Account'}
          className="ml-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-0.5 transition-transform duration-150 hover:scale-[1.03] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          <span className="google-avatar-ring flex h-9 w-9 items-center justify-center rounded-full p-[2px]">
            {isWorkspaceConnected && user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Google Account'}
                referrerPolicy="no-referrer"
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--google-blue)] font-display text-sm font-semibold text-white dark:bg-[#1A73E8]">
                {avatarInitial}
              </span>
            )}
          </span>
        </button>
      </div>

      {/* Floating Popovers */}
      <AppsLauncherPopover
        isOpen={isAppsLauncherOpen}
        onClose={() => onSetAppsLauncherOpen(false)}
        onInspectService={onInspectService}
        onManageAllServices={() => {
          onSetAppsLauncherOpen(false);
          onNavigate('services');
        }}
        anchorRef={appsButtonRef}
      />

      <AccountMenuPopover
        isOpen={isAccountMenuOpen}
        onClose={() => onSetAccountMenuOpen(false)}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onOpenSettings={onOpenSettings}
        onOpenServices={() => onNavigate('services')}
        anchorRef={accountButtonRef}
      />
    </header>
  );
};
