import React, { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Layers, Sparkles } from 'lucide-react';
import { GOOGLE_SERVICES } from '../../data/googleServices';
import type { SessionContextSnapshot } from '../../types/chat';
import { getSafeExternalUrl } from '../../utils/chatStreamParser';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface SessionContextBarProps {
  sessionTitle: string;
  snapshot: SessionContextSnapshot;
  onInspectService?: (serviceId: (typeof GOOGLE_SERVICES)[number]['id']) => void;
}

const SERVICE_MAP = new Map(GOOGLE_SERVICES.map((svc) => [svc.id, svc]));

export const SessionContextBar: React.FC<SessionContextBarProps> = ({
  sessionTitle,
  snapshot,
  onInspectService,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const combinedServices = Array.from(
    new Set([...snapshot.pinnedServices, ...snapshot.touchedServices])
  );
  const itemCount = snapshot.recentItems.length;
  const serviceCount = combinedServices.length;

  const badgeText =
    itemCount > 0
      ? `${itemCount} ${itemCount === 1 ? 'item' : 'items'}${
          serviceCount > 0 ? ` · ${serviceCount} ${serviceCount === 1 ? 'service' : 'services'}` : ''
        }`
      : serviceCount > 0
        ? `${serviceCount} ${serviceCount === 1 ? 'service' : 'services'} in scope`
        : 'Active thread';

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/75 px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--google-blue)]" aria-hidden="true" />
          <span className="truncate font-display text-xs font-medium text-[var(--text-primary)]">
            {sessionTitle || 'Current Session'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          aria-controls="session-context-panel"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          <Layers className="h-3 w-3 text-[var(--google-blue)]" aria-hidden="true" />
          <span>Session Context</span>
          <span className="text-[var(--text-muted)]">· {badgeText}</span>
          {isExpanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
          )}
        </button>
      </div>

      {isExpanded && (
        <section
          id="session-context-panel"
          aria-label="Session context workspace"
          className="animate-popover-enter mt-2 rounded-[20px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-3.5 shadow-[var(--shadow-card)]"
        >
          {combinedServices.length > 0 && (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Services in Thread Context
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {combinedServices.map((svcId) => {
                  const meta = SERVICE_MAP.get(svcId);
                  const isPinned = snapshot.pinnedServices.includes(svcId);
                  return (
                    <button
                      key={svcId}
                      type="button"
                      onClick={() => onInspectService?.(svcId)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
                    >
                      <GoogleServiceIcon serviceId={svcId} size={13} />
                      <span>{meta?.shortName ?? svcId}</span>
                      {isPinned && (
                        <span className="text-[10px] font-normal text-[var(--google-blue-strong)] dark:text-[var(--google-blue)]">
                          pinned
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {snapshot.recentItems.length > 0 ? (
            <div className={combinedServices.length > 0 ? 'mt-3.5 border-t border-[var(--border-hairline)] pt-3' : ''}>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Recently Created &amp; Referenced Items
              </p>
              <ul className="mt-2 space-y-1.5">
                {snapshot.recentItems.map((item) => {
                  const safeUrl = getSafeExternalUrl(item.url);
                  const svcMeta =
                    item.serviceId === 'search' ? null : SERVICE_MAP.get(item.serviceId);
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-tonal)]/75 px-2.5 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {item.serviceId !== 'search' ? (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-elevated)]">
                            <GoogleServiceIcon serviceId={item.serviceId} size={14} />
                          </span>
                        ) : null}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {svcMeta?.shortName ?? 'Google'} · {item.statusLabel}
                          </p>
                        </div>
                      </div>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--google-blue-strong)] transition-colors hover:bg-[var(--surface-hover)] dark:text-[var(--google-blue)]"
                        >
                          <span>Open</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p
              className={`text-xs leading-relaxed text-[var(--text-secondary)] ${
                combinedServices.length > 0 ? 'mt-3 border-t border-[var(--border-hairline)] pt-2.5' : ''
              }`}
            >
              Documents, events, emails, places, and tasks referenced in this thread are tracked
              here automatically so the Manager keeps context across follow-up turns.
            </p>
          )}
        </section>
      )}
    </div>
  );
};
