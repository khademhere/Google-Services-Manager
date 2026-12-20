import React, { useEffect } from 'react';
import {
  ArrowRight,
  AudioLines,
  ExternalLink,
  History,
  MessageSquare,
  Repeat,
  X,
} from 'lucide-react';
import type { ActivityHistoryEntry } from '../../types/chat';
import { getSafeExternalUrl } from '../../utils/chatStreamParser';
import { getServiceLabel } from '../../utils/workspaceContext';
import { GoogleGIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface RecentActivityDrawerProps {
  isOpen: boolean;
  entries: ActivityHistoryEntry[];
  onClose: () => void;
  onViewInChat: (sessionId?: string) => void;
  onOpenFullLog: () => void;
}

function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const RecentActivityDrawer: React.FC<RecentActivityDrawerProps> = ({
  isOpen,
  entries,
  onClose,
  onViewInChat,
  onOpenFullLog,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const recent = entries.slice(0, 14);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Recent Activity"
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
    >
      {/* Subtle scrim */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/36"
      />

      {/* Mobile Bottom Sheet / Desktop Right Slide-Over Drawer */}
      <aside className="animate-sheet-up sm:animate-drawer-right relative z-10 flex max-h-[86dvh] w-full flex-col rounded-t-[28px] border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] shadow-2xl sm:h-full sm:max-h-none sm:max-w-[400px] sm:rounded-l-[28px] sm:rounded-tr-none sm:border-l sm:border-t-0">
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[var(--border-strong)] sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--surface-tonal)] text-[var(--text-primary)]">
              <History className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-medium text-[var(--text-primary)]">
                Recent Activity
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {entries.length} {entries.length === 1 ? 'action' : 'actions'} logged across Chat,
                Voice &amp; Routines
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close recent activity drawer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Recent Timeline */}
        <div className="workspace-scroll flex-1 overflow-y-auto px-4 py-4">
          {recent.length > 0 ? (
            <div className="space-y-2.5">
              {recent.map((entry) => {
                const safeUrl = getSafeExternalUrl(entry.url);
                const serviceName = getServiceLabel(entry.serviceId);
                const SourceIcon =
                  entry.source === 'voice'
                    ? AudioLines
                    : entry.source === 'routine'
                      ? Repeat
                      : MessageSquare;

                return (
                  <div
                    key={entry.id}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-3.5 transition-colors hover:bg-[var(--surface-elevated)]"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
                        {entry.serviceId === 'search' ? (
                          <GoogleGIcon size={15} />
                        ) : (
                          <GoogleServiceIcon serviceId={entry.serviceId} size={15} />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-display text-xs font-medium text-[var(--text-primary)]">
                            {entry.actionLabel}
                          </p>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                            {formatClock(entry.timestamp)}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                          {entry.detail}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-canvas)] px-2 py-0.5 text-[10px] font-medium capitalize text-[var(--text-muted)]">
                            <SourceIcon className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>{entry.source ?? 'chat'}</span>
                          </span>

                          <div className="flex items-center gap-1.5">
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--google-blue)] hover:bg-[var(--surface-hover)]"
                              >
                                <span>{serviceName.replace(/^Google\s+/, '')}</span>
                                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onViewInChat(entry.sessionId);
                              }}
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-active-pill)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-on-active-pill)] hover:opacity-90"
                            >
                              <span>View in Chat</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-10 text-center">
              <p className="font-display text-sm font-medium text-[var(--text-primary)]">
                No recent actions yet
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Actions from Chat, Live Voice, and Smart Routines appear here live.
              </p>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="border-t border-[var(--border-hairline)] p-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullLog();
            }}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--surface-tonal)] text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
          >
            <span>Open Full Activity Log</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </div>
  );
};
