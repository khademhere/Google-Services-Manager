import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  History,
  Menu,
  Moon,
  Search,
  Sun,
  X,
  ArrowRight,
  Compass,
  SlidersHorizontal,
  Plus,
} from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import { NAVIGATION_VIEWS } from '../../data/googleServices';
import {
  CommandPaletteItem,
  GoogleServiceId,
  ThemeMode,
  WorkspaceViewId,
} from '../../types/workspace';
import { buildCommandPaletteItems } from '../../utils/workspaceLogic';
import {
  GeminiSparkleIcon,
  GoogleNineDotIcon,
  GoogleServiceIcon,
} from '../icons/GoogleServiceIcons';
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
  onNewSession: () => void;
  onOpenSettings: () => void;
  onSubmitCommandAsPrompt: (text: string) => void;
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
  onNewSession,
  onOpenSettings,
  onSubmitCommandAsPrompt,
  isVoiceOpen = false,
  isVoiceActive = false,
  onStartOrToggleVoice,
  isRecentActivityOpen = false,
  recentActivityCount = 0,
  onToggleRecentActivity,
}) => {
  const { services, activeCount, totalCount, isWorkspaceConnected, user } = useServices();

  const [commandQuery, setCommandQuery] = useState('');
  const [isCommandFocused, setIsCommandFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const commandContainerRef = useRef<HTMLDivElement | null>(null);
  const appsButtonRef = useRef<HTMLButtonElement | null>(null);
  const accountButtonRef = useRef<HTMLButtonElement | null>(null);

  const paletteItems = useMemo(
    () => buildCommandPaletteItems(commandQuery, services, NAVIGATION_VIEWS),
    [commandQuery, services]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [commandQuery]);

  // Global Ctrl+K / Cmd+K shortcut to focus command bar
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        setIsCommandFocused(true);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Close command dropdown on outside click
  useEffect(() => {
    if (!isCommandFocused) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        commandContainerRef.current &&
        !commandContainerRef.current.contains(event.target as Node)
      ) {
        setIsCommandFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isCommandFocused]);

  const executePaletteItem = (item: CommandPaletteItem) => {
    setIsCommandFocused(false);
    setCommandQuery('');
    searchInputRef.current?.blur();

    if (item.type === 'view' && item.targetView) {
      onNavigate(item.targetView);
    } else if (item.type === 'service' && item.serviceId) {
      onInspectService(item.serviceId);
    } else if (item.type === 'action') {
      if (item.actionId === 'new-session') onNewSession();
      if (item.actionId === 'toggle-theme') onToggleTheme();
      if (item.actionId === 'open-settings') onOpenSettings();
    }
  };

  const handleCommandKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setIsCommandFocused(false);
      searchInputRef.current?.blur();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (paletteItems.length > 0 ? (prev + 1) % paletteItems.length : 0));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) =>
        paletteItems.length > 0 ? (prev - 1 + paletteItems.length) % paletteItems.length : 0
      );
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (paletteItems[activeIndex]) {
        executePaletteItem(paletteItems[activeIndex]);
      } else if (commandQuery.trim()) {
        onSubmitCommandAsPrompt(commandQuery.trim());
        setCommandQuery('');
        setIsCommandFocused(false);
        searchInputRef.current?.blur();
      }
    }
  };

  const avatarInitial = (user?.displayName || user?.email || 'G')[0].toUpperCase();
  const statusPillLabel = isWorkspaceConnected
    ? `${activeCount}/${totalCount} Connected`
    : `${activeCount}/${totalCount} Services Active`;

  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 transition-colors duration-200 sm:px-4">
      {/* Left Zone: Menu Toggle + Brand Lockup */}
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onToggleMobileDrawer}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] md:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleRail}
          aria-label={isRailCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
          aria-expanded={!isRailCollapsed}
          className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] md:inline-flex"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="group flex items-center gap-2.5 rounded-full py-1.5 pl-1 pr-3 text-left transition-colors duration-150 hover:bg-[var(--surface-tonal)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          <GeminiSparkleIcon size={24} animated idSuffix="topbar" className="shrink-0" />
          <span className="font-display whitespace-nowrap text-[17px] font-medium tracking-[-0.015em] text-[var(--text-primary)]">
            <span className="hidden sm:inline">Google Services Manager</span>
            <span className="sm:hidden">Services Manager</span>
          </span>
        </button>
      </div>

      {/* Center Zone: Pill Global Search / Command Bar */}
      <div ref={commandContainerRef} className="relative hidden max-w-[560px] flex-1 md:block">
        <div
          data-focused={isCommandFocused}
          className="gemini-focus-ring gemini-focus-glow flex h-11 items-center gap-2.5 rounded-full border border-transparent bg-[var(--surface-tonal)] px-4 transition-all duration-200 hover:bg-[var(--surface-pill)] focus-within:bg-[var(--surface-elevated)]"
        >
          <Search
            className="h-[18px] w-[18px] shrink-0 text-[var(--text-secondary)]"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={commandQuery}
            onFocus={() => setIsCommandFocused(true)}
            onChange={(event) => setCommandQuery(event.target.value)}
            onKeyDown={handleCommandKeyDown}
            placeholder="Ask Manager or jump to a Google service..."
            aria-label="Ask Manager or jump to a Google service"
            aria-expanded={isCommandFocused}
            aria-controls="global-command-results"
            className="w-full min-w-0 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {commandQuery ? (
            <button
              type="button"
              onClick={() => {
                setCommandQuery('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <kbd className="hidden shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-muted)] lg:inline-block">
              Ctrl+K
            </kbd>
          )}
        </div>

        {/* Interactive Command / Quick-Jump Popover */}
        {isCommandFocused && (
          <div
            id="global-command-results"
            role="listbox"
            aria-label="Quick navigation and Google services"
            className="animate-popover-enter absolute left-0 right-0 top-[52px] z-50 overflow-hidden rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-2 shadow-[var(--shadow-popover)]"
          >
            {paletteItems.length > 0 ? (
              <div className="workspace-scroll max-h-[340px] space-y-0.5 overflow-y-auto">
                {paletteItems.map((item, idx) => {
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => executePaletteItem(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors duration-100 ${
                        isHighlighted
                          ? 'bg-[var(--surface-tonal)] text-[var(--text-primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--surface-tonal)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-rail)]">
                          {item.serviceId ? (
                            <GoogleServiceIcon serviceId={item.serviceId} size={18} />
                          ) : item.actionId === 'new-session' ? (
                            <Plus className="h-4 w-4 text-[var(--google-blue)]" aria-hidden="true" />
                          ) : item.actionId === 'open-settings' ? (
                            <SlidersHorizontal
                              className="h-4 w-4 text-[var(--text-secondary)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <Compass
                              className="h-4 w-4 text-[var(--google-blue)]"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {item.label}
                          </div>
                          <div className="truncate text-xs text-[var(--text-secondary)]">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-medium capitalize text-[var(--text-muted)]">
                        {item.type}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSubmitCommandAsPrompt(commandQuery.trim());
                  setCommandQuery('');
                  setIsCommandFocused(false);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors hover:bg-[var(--surface-tonal)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <GeminiSparkleIcon size={18} idSuffix="cmd-fallback" className="shrink-0" />
                  <span className="truncate text-sm text-[var(--text-primary)]">
                    Ask Manager: &ldquo;{commandQuery.trim()}&rdquo;
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[var(--google-blue)]" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right Zone: Live Service Status Pill, Theme Switch, 9-Dot Launcher, User Avatar */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        {/* Synced AI & Connected Services Status Pill */}
        <button
          type="button"
          onClick={() => onNavigate('services')}
          title={
            isWorkspaceConnected
              ? `Google Workspace connected · ${activeCount} of ${totalCount} services active`
              : `${activeCount} of ${totalCount} services active for Manager`
          }
          className="hidden h-9 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:inline-flex"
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
          aria-label={isVoiceOpen ? 'Focus active Live Voice session' : 'Talk to Manager with Live Voice'}
          aria-pressed={isVoiceOpen}
          title={isVoiceOpen ? 'Live Voice session open' : 'Talk to Manager (Live Voice)'}
          className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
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
            className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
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
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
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
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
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
          className="ml-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-0.5 transition-transform duration-150 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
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
