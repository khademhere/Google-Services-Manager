import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Grid2x2,
  MessageSquare,
  Pencil,
  Plus,
  Repeat,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { NAVIGATION_VIEWS } from '../../data/googleServices';
import type { ChatSessionRecord } from '../../types/chat';
import { WorkspaceViewId } from '../../types/workspace';
import { GeminiSparkleIcon } from '../icons/GoogleServiceIcons';

interface NavigationRailProps {
  activeView: WorkspaceViewId;
  isCollapsed: boolean;
  isMobileOpen: boolean;
  connectedCount: number;
  totalCount: number;
  sessions: ChatSessionRecord[];
  activeSessionId: string;
  onNavigate: (view: WorkspaceViewId) => void;
  onNewSession: () => void;
  onSelectSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, nextTitle: string) => void;
  onDeleteSession: (sessionId: string) => void;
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
  sessions,
  activeSessionId,
  onNavigate,
  onNewSession,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  onOpenSettings,
  onCloseMobile,
}) => {
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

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

  const startEditingSession = (session: ChatSessionRecord) => {
    setEditingSessionId(session.id);
    setEditingTitle(session.title);
  };

  const commitSessionRename = (sessionId: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameSession(sessionId, trimmed);
    }
    setEditingSessionId(null);
    setEditingTitle('');
  };

  const cancelSessionRename = () => {
    setEditingSessionId(null);
    setEditingTitle('');
  };

  // Show saved sessions with messages, plus active session when multiple exist
  const visibleSessions = sessions.filter(
    (sess) => sess.messages.length > 0 || (sessions.length > 1 && sess.id === activeSessionId)
  );

  const renderRailContents = (collapsed: boolean, mobile: boolean) => (
    <div className="flex h-full flex-col px-3 py-4">
      <div className="shrink-0">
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

      {/* Recent Sessions Section (Expanded Rail Only — Gracefully Hidden When Collapsed) */}
      {!collapsed ? (
        <section
          aria-label="Recent sessions"
          className="mt-4 flex min-h-0 flex-1 flex-col border-t border-[var(--border-hairline)] pt-3"
        >
          <div className="mb-1.5 flex items-center justify-between px-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Recent Sessions
            </h2>
            {visibleSessions.length > 0 && (
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                {visibleSessions.length}
              </span>
            )}
          </div>

          {visibleSessions.length === 0 ? (
            <p className="px-2 py-2 text-xs leading-relaxed text-[var(--text-muted)]">
              Your Manager conversations are saved here automatically.
            </p>
          ) : (
            <div className="workspace-scroll min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5">
              {visibleSessions.map((session) => {
                const isSelected = session.id === activeSessionId && activeView === 'home';
                const isEditing = editingSessionId === session.id;

                if (isEditing) {
                  return (
                    <form
                      key={session.id}
                      onSubmit={(event) => {
                        event.preventDefault();
                        commitSessionRename(session.id);
                      }}
                      className="flex items-center gap-1 rounded-2xl bg-[var(--surface-elevated)] px-2 py-1 ring-1 ring-[var(--google-blue)]"
                    >
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') cancelSessionRename();
                        }}
                        aria-label="Rename session title"
                        autoFocus
                        maxLength={60}
                        className="min-w-0 flex-1 bg-transparent px-1 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save session title"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--google-blue)] hover:bg-[var(--surface-hover)]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={cancelSessionRename}
                        aria-label="Cancel rename"
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  );
                }

                return (
                  <div
                    key={session.id}
                    className={`group flex items-center gap-1 rounded-2xl pr-1 transition-colors ${
                      isSelected
                        ? 'bg-[var(--surface-tonal)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession(session.id);
                        if (mobile) onCloseMobile();
                      }}
                      aria-current={isSelected ? 'true' : undefined}
                      title={session.title}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl py-2 pl-3 pr-1 text-left text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
                    >
                      <MessageSquare
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isSelected
                            ? 'text-[var(--google-blue-strong)] dark:text-[var(--google-blue)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{session.title}</span>
                    </button>

                    <div className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => startEditingSession(session)}
                        aria-label={`Rename session ${session.title}`}
                        title="Rename session"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(session.id)}
                        aria-label={`Delete session ${session.title}`}
                        title="Delete session"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-red-500/10 hover:text-[var(--google-red)] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <div className="flex-1" />
      )}

      {/* Bottom Utility Area: Connected Services Counter + Settings */}
      <div className="mt-3 shrink-0 space-y-1.5 border-t border-[var(--border-hairline)] pt-3">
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
          {isMobileOpen ? renderRailContents(false, true) : null}
        </aside>
      </div>
    </>
  );
};
