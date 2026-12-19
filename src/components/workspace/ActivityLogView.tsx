import React, { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { ShellActivityEntry } from '../../types/workspace';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface ActivityLogViewProps {
  entries: ShellActivityEntry[];
}

type ActivityFilter = 'all' | 'session' | 'service';

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({ entries }) => {
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return entries;
    if (filter === 'session') {
      return entries.filter((item) => item.category === 'session' || item.category === 'navigation');
    }
    return entries.filter((item) => item.category === 'service');
  }, [entries, filter]);

  return (
    <div className="animate-view-enter workspace-scroll h-full overflow-y-auto px-4 py-7 sm:px-8 sm:py-9">
      <div className="mx-auto max-w-[960px]">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[28px]">
              Activity Log
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Transparent timeline of workspace sessions, service toggles, and upcoming multi-app
              tool executions.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter activity log"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-tonal)] p-1"
          >
            {(
              [
                { id: 'all', label: 'All Activity' },
                { id: 'session', label: 'Sessions' },
                { id: 'service', label: 'Services' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                    active
                      ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Activity Timeline */}
        {filteredEntries.length > 0 ? (
          <div className="mt-6 divide-y divide-[var(--border-hairline)] rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)]">
            {filteredEntries.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span className="font-mono tabular-nums">{entry.timestamp}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="capitalize">{entry.category}</span>
                  </div>
                  <p className="mt-1 font-display text-sm font-medium text-[var(--text-primary)]">
                    {entry.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{entry.detail}</p>
                </div>

                {entry.serviceIds && entry.serviceIds.length > 0 && (
                  <div className="flex shrink-0 items-center -space-x-1">
                    {entry.serviceIds.slice(0, 5).map((svcId) => (
                      <span
                        key={svcId}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)]"
                      >
                        <GoogleServiceIcon serviceId={svcId} size={15} />
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
              <History className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="font-display text-base font-medium text-[var(--text-primary)]">
              No matching activity yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Toggle a service or stage a prompt in Manager Home to see live shell entries appear here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
