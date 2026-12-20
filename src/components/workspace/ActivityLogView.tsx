import React, { useMemo, useState } from 'react';
import {
  AudioLines,
  ExternalLink,
  History,
  MessageSquare,
  Repeat,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { GOOGLE_SERVICES } from '../../data/googleServices';
import type { ActivityHistoryEntry, ActivitySource, ActivityStatus } from '../../types/chat';
import type { GoogleServiceId } from '../../types/workspace';
import { getSafeExternalUrl } from '../../utils/chatStreamParser';
import {
  filterActivityEntries,
  getServiceLabel,
  groupActivityEntriesByDate,
  type ActivityStatusFilter,
} from '../../utils/workspaceContext';
import { GoogleGIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface ActivityLogViewProps {
  entries: ActivityHistoryEntry[];
  existingSessionIds: Set<string>;
  onViewInChat: (sessionId?: string) => void;
  onClearLog: () => void;
}

function formatEntryTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getStatusBadge(status: ActivityStatus): { label: string; className: string } {
  switch (status) {
    case 'completed':
      return {
        label: 'Done',
        className:
          'bg-[#E6F4EA] text-[#137333] dark:bg-[#34A853]/18 dark:text-[#81C995]',
      };
    case 'draft':
      return {
        label: 'Draft',
        className:
          'bg-[#E8F0FE] text-[#174EA6] dark:bg-[#4285F4]/20 dark:text-[#A8C7FA]',
      };
    case 'pending':
      return {
        label: 'Pending',
        className:
          'bg-[#FEF7E0] text-[#B06000] dark:bg-[#FBBC04]/18 dark:text-[#FDE293]',
      };
    case 'paused':
      return {
        label: 'Skipped',
        className:
          'bg-[var(--surface-hover)] text-[var(--text-secondary)]',
      };
    case 'error':
      return {
        label: 'Error',
        className:
          'bg-[#FCE8E6] text-[#C5221F] dark:bg-[#EA4335]/18 dark:text-[#F28B82]',
      };
  }
}

function getSourceMeta(source: ActivitySource | undefined): {
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  if (source === 'voice') return { label: 'Voice', Icon: AudioLines };
  if (source === 'routine') return { label: 'Routine', Icon: Repeat };
  return { label: 'Chat', Icon: MessageSquare };
}

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({
  entries,
  existingSessionIds,
  onViewInChat,
  onClearLog,
}) => {
  const [serviceFilter, setServiceFilter] = useState<GoogleServiceId | 'search' | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<ActivitySource | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ActivityStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isConfirmingClear, setIsConfirmingClear] = useState(false);

  const filteredEntries = useMemo(
    () =>
      filterActivityEntries(entries, {
        serviceId: serviceFilter,
        source: sourceFilter,
        status: statusFilter,
        searchQuery,
      }),
    [entries, serviceFilter, sourceFilter, statusFilter, searchQuery]
  );

  const groupedEntries = useMemo(
    () => groupActivityEntriesByDate(filteredEntries),
    [filteredEntries]
  );

  const hasActiveFilters =
    serviceFilter !== 'all' ||
    sourceFilter !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setServiceFilter('all');
    setSourceFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  return (
    <div className="animate-view-enter workspace-scroll h-full overflow-y-auto px-4 py-7 sm:px-8 sm:py-9">
      <div className="mx-auto max-w-[1040px]">
        {/* Header Bar */}
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[28px]">
              Activity Log
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Live execution timeline of Google Workspace actions triggered across Text Chat, Live
              Voice, and Smart Routines.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {entries.length > 0 &&
              (isConfirmingClear ? (
                <div className="flex items-center gap-1.5 rounded-full border border-[#EA4335]/35 bg-[#FCE8E6]/60 px-2 py-1 dark:bg-[#EA4335]/15">
                  <span className="pl-2 text-xs font-medium text-[#A50E0E] dark:text-[#F2B8B5]">
                    Clear {entries.length} items?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearLog();
                      setIsConfirmingClear(false);
                    }}
                    className="inline-flex h-7 items-center rounded-full bg-[#EA4335] px-3 text-xs font-medium text-white hover:bg-[#D93025]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsConfirmingClear(false)}
                    className="inline-flex h-7 items-center rounded-full px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsConfirmingClear(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear Log</span>
                </button>
              ))}
          </div>
        </div>

        {/* Material 3 Filter & Search Controls */}
        <div className="mt-5 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Search Box */}
            <div className="relative flex h-10 w-full items-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 focus-within:border-[var(--google-blue)] focus-within:bg-[var(--surface-elevated)] lg:max-w-[320px]">
              <Search className="mr-2 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search actions, services, or routines..."
                aria-label="Search activity log"
                className="w-full min-w-0 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear activity search"
                  className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Source & Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Source Segmented Pill */}
              <div
                role="group"
                aria-label="Filter by source"
                className="inline-flex items-center gap-0.5 rounded-full bg-[var(--surface-tonal)] p-1"
              >
                {(
                  [
                    { id: 'all', label: 'All Sources' },
                    { id: 'chat', label: 'Chat' },
                    { id: 'voice', label: 'Voice' },
                    { id: 'routine', label: 'Routine' },
                  ] as const
                ).map((item) => {
                  const active = sourceFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSourceFilter(item.id)}
                      aria-pressed={active}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Status Segmented Pill */}
              <div
                role="group"
                aria-label="Filter by status"
                className="inline-flex items-center gap-0.5 rounded-full bg-[var(--surface-tonal)] p-1"
              >
                {(
                  [
                    { id: 'all', label: 'All Status' },
                    { id: 'done', label: 'Done' },
                    { id: 'draft', label: 'Draft' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'skipped_error', label: 'Skipped / Error' },
                  ] as const
                ).map((item) => {
                  const active = statusFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setStatusFilter(item.id)}
                      aria-pressed={active}
                      className={`rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Service Filter Pills (All 13 Google Apps) */}
          <div
            role="group"
            aria-label="Filter by Google service"
            className="workspace-scroll flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            <button
              type="button"
              onClick={() => setServiceFilter('all')}
              aria-pressed={serviceFilter === 'all'}
              className={`inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                serviceFilter === 'all'
                  ? 'border-[var(--google-blue)]/40 bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-tonal)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              All Services
            </button>

            {GOOGLE_SERVICES.map((svc) => {
              const active = serviceFilter === svc.id;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setServiceFilter(svc.id)}
                  aria-pressed={active}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[var(--google-blue)]/40 bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-tonal)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <GoogleServiceIcon serviceId={svc.id} size={13} />
                  <span>{svc.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Date-Grouped Execution Timeline */}
        {groupedEntries.length > 0 ? (
          <div className="mt-6 space-y-6">
            {groupedEntries.map((group) => (
              <section key={group.label} aria-label={`${group.label} activity`}>
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {group.label}
                  </h2>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {group.entries.length} {group.entries.length === 1 ? 'action' : 'actions'}
                  </span>
                </div>

                <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)]">
                  {group.entries.map((entry, idx) => {
                    const statusBadge = getStatusBadge(entry.status);
                    const sourceMeta = getSourceMeta(entry.source);
                    const SourceIcon = sourceMeta.Icon;
                    const safeUrl = getSafeExternalUrl(entry.url);
                    const serviceName = getServiceLabel(entry.serviceId);
                    const canJumpToChat =
                      !entry.sessionId || existingSessionIds.has(entry.sessionId);

                    return (
                      <div
                        key={entry.id}
                        style={{ animationDelay: `${Math.min(idx * 25, 180)}ms` }}
                        className="animate-card-enter flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--surface-elevated)]/70 sm:flex-row sm:items-center sm:px-5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
                            {entry.serviceId === 'search' ? (
                              <GoogleGIcon size={17} />
                            ) : (
                              <GoogleServiceIcon serviceId={entry.serviceId} size={17} />
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-sm font-medium text-[var(--text-primary)]">
                                {entry.actionLabel}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium ${statusBadge.className}`}
                              >
                                {statusBadge.label}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
                                <SourceIcon className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>{sourceMeta.label}</span>
                              </span>
                            </div>

                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {entry.detail}
                            </p>

                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                              <span className="font-mono tabular-nums">
                                {formatEntryTime(entry.timestamp)}
                              </span>
                              <span aria-hidden="true">&middot;</span>
                              <span>{serviceName}</span>
                              {entry.sessionTitle && (
                                <>
                                  <span aria-hidden="true">&middot;</span>
                                  <span className="truncate max-w-[200px]">
                                    {entry.sessionTitle}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Right Action Links: Open in [Service] + View in Chat */}
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-12 sm:pl-0">
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
                            >
                              <span>Open in {serviceName.replace(/^Google\s+/, '')}</span>
                              <ExternalLink className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                            </a>
                          )}

                          {canJumpToChat && (
                            <button
                              type="button"
                              onClick={() => onViewInChat(entry.sessionId)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--surface-active-pill)] px-3 text-xs font-medium text-[var(--text-on-active-pill)] transition-opacity hover:opacity-90"
                            >
                              <MessageSquare className="h-3 w-3" aria-hidden="true" />
                              <span>View in Chat</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
              <History className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-display text-base font-medium text-[var(--text-primary)]">
              {hasActiveFilters ? 'No actions match your filters' : 'No actions logged yet'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {hasActiveFilters
                ? 'Try clearing a filter pill or broadening your search term.'
                : 'Ask the Manager in chat, speak in Live Voice, or click Run Now on a Smart Routine to see live Google Workspace actions appear here.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex h-9 items-center rounded-full bg-[var(--surface-active-pill)] px-4 text-xs font-medium text-[var(--text-on-active-pill)]"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
