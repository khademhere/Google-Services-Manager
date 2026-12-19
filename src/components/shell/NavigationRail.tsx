import React, { useEffect } from 'react';
import {
  Activity,
  Grid2x2,
  Plus,
  Repeat,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { NAVIGATION_VIEWS } from '../../data/googleServices';
import { WorkspaceViewId } from '../../types/workspace';
import { GeminiSparkleIcon } from '../icons/GoogleServiceIcons';

interface NavigationRailProps {
  activeView: WorkspaceViewId;
  isCollapsed: boolean;
  isMobileOpen: boolean;
  connectedCount: number;
  totalCount: number;
  onNavigate: (view: WorkspaceViewId) => void;
  onNewSession: () => void;
  onOpenSettings: () => void;
  onCloseMobile: () => void;
}

const VIEW_ICONS: Record<WorkspaceViewId, React.ComponentType<{ className?: string }>> = {
  home: Sparkles,
  services: Grid2x2,
  routines: Repeat,
  activity: Activity,
};

export const NavigationRail: React.FC<NavigationRailProps> = ({
  activeView,
  isCollapsed,
  isMobileOpen,
  connectedCount,
  totalCount,
  onNavigate,
  onNewSession,
  onOpenSettings,
  onCloseMobile,
}) => {
  // Close mobile drawer on Escape
  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isMobileOpen, onCloseMobile]);

  const renderRailContents = (collapsed: boolean, mobile: boolean) => (
    <div className="flex h-full flex-col justify-between px-3 py-4">
      <div>
        {/* Mobile Drawer Header */}
        {mobile && (
          <div className="mb-4 flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <GeminiSparkleIcon size={22} idSuffix="mobile-drawer" />
              <span className="font-display text-base font-medium text-[var(--text-primary)]">
                Services Manager
              </span>
            </div>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation drawer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Primary Material 3 Tonal FAB CTA: + New Session */}
        <div className={`mb-5 ${collapsed ? 'flex justify-center' : ''}`}>
          <button
            type="button"
            onClick={onNewSession}
            title="New Session"
            aria-label="New Session"
            className={`group inline-flex items-center justify-center gap-2.5 font-display text-sm font-medium whitespace-nowrap text-[var(--text-on-fab)] bg-[var(--surface-fab)] transition-all duration-200 ease-[var(--ease-m3-emphasized)] hover:bg-[var(--surface-fab-hover)] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
              collapsed
                ? 'h-12 w-12 rounded-2xl'
                : 'h-12 w-full rounded-2xl px-4 justify-start'
            }`}
          >
            <Plus
              className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:rotate-90"
              aria-hidden="true"
            />
            {!collapsed && <span>New Session</span>}
          </button>
        </div>

        {/* Main Navigation Items */}
        <nav aria-label="Workspace navigation" className="space-y-1">
          {NAVIGATION_VIEWS.map((view) => {
            const Icon = VIEW_ICONS[view.id];
            const isActive = activeView === view.id;

            return (
              <button
                key={view.id}
                type="button"
                onClick={() => onNavigate(view.id)}
                aria-current={isActive ? 'page' : undefined}
                title={collapsed ? view.label : undefined}
                className={`group relative flex w-full items-center rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                  collapsed
                    ? 'h-11 justify-center px-0'
                    : 'h-11 justify-start gap-3.5 px-4'
                } ${
                  isActive
                    ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] shrink-0 ${
                    isActive
                      ? 'text-[var(--text-on-active-pill)]'
                      : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                  }`}
                  aria-hidden="true"
                />
                {!collapsed && <span className="truncate">{view.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Utility Area: Connected Services Counter + Settings */}
      <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3">
        <button
          type="button"
          onClick={() => onNavigate('services')}
          title={`${connectedCount} of ${totalCount} Google services connected`}
          aria-label={`${connectedCount} of ${totalCount} connected services`}
          className={`flex w-full items-center rounded-2xl bg-[var(--surface-tonal)] transition-colors duration-150 hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
            collapsed
              ? 'flex-col justify-center px-1 py-2.5 text-center'
              : 'justify-between px-3.5 py-2.5 text-left'
          }`}
        >
          {collapsed ? (
            <>
              <span className="font-mono text-xs font-semibold tabular-nums text-[var(--google-blue-strong)] dark:text-[var(--google-blue)]">
                {connectedCount}
              </span>
              <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">Apps</span>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  Connected Services
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Workspace scope
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[var(--surface-elevated)] px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-[var(--google-blue-strong)] shadow-xs dark:text-[var(--google-blue)]">
                {connectedCount}/{totalCount}
              </span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (mobile) onCloseMobile();
            onOpenSettings();
          }}
          title={collapsed ? 'Settings' : undefined}
          aria-label="Settings"
          className={`flex w-full items-center rounded-full text-sm font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
            collapsed ? 'h-10 justify-center px-0' : 'h-10 justify-start gap-3.5 px-4'
          }`}
        >
          <Settings className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          {!collapsed && <span>Settings</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Navigation Rail */}
      <aside
        aria-label="Primary navigation rail"
        data-collapsed={isCollapsed}
        className={`hidden shrink-0 border-r border-[var(--border-hairline)] bg-[var(--surface-rail)] transition-[width] duration-300 ease-[var(--ease-m3-emphasized)] md:block ${
          isCollapsed ? 'w-[76px]' : 'w-[260px]'
        }`}
      >
        {renderRailContents(isCollapsed, false)}
      </aside>

      {/* Mobile Slide-Out Drawer */}
      <div
        aria-hidden={!isMobileOpen}
        className={`fixed inset-0 z-50 md:hidden ${
          isMobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {/* Backdrop scrim */}
        <div
          onClick={onCloseMobile}
          className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${
            isMobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Drawer Panel */}
        <aside
          aria-label="Mobile navigation drawer"
          className={`absolute bottom-0 left-0 top-0 w-[284px] max-w-[85vw] rounded-r-[28px] bg-[var(--surface-rail)] transition-transform duration-300 ease-[var(--ease-m3-emphasized)] ${
            isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full shadow-none invisible'
          }`}
        >
          {renderRailContents(false, true)}
        </aside>
      </div>
    </>
  );
};
