import React, { useEffect } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Info,
  PauseCircle,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import { GoogleServiceId, ServiceConnectionStatus } from '../../types/workspace';
import { GoogleSignInButton } from '../common/GoogleSignInButton';
import { GeminiSparkleIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface ServicePeekDrawerProps {
  serviceId: GoogleServiceId | null;
  onClose: () => void;
  onAskManager: (serviceId: GoogleServiceId) => void;
}

const STATUS_META: Record<
  ServiceConnectionStatus,
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  connected: {
    label: 'Connected',
    className:
      'bg-[#E6F4EA] text-[#137333] dark:bg-[#34A853]/18 dark:text-[#81C995]',
    icon: CheckCircle2,
  },
  ready: {
    label: 'Ready',
    className:
      'bg-[#E8F0FE] text-[#1967D2] dark:bg-[#4285F4]/18 dark:text-[#8AB4F8]',
    icon: Sparkles,
  },
  paused: {
    label: 'Paused',
    className:
      'bg-[var(--surface-hover)] text-[var(--text-secondary)]',
    icon: PauseCircle,
  },
};

export const ServicePeekDrawer: React.FC<ServicePeekDrawerProps> = ({
  serviceId,
  onClose,
  onAskManager,
}) => {
  const {
    services,
    isWorkspaceConnected,
    isSigningIn,
    signInWithGoogle,
    isServiceEnabled,
    getServiceStatus,
    toggleService,
    summaries,
    refreshServiceSummary,
  } = useServices();

  const service = serviceId ? services.find((s) => s.id === serviceId) ?? null : null;

  // Escape closes drawer
  useEffect(() => {
    if (!serviceId) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [serviceId, onClose]);

  // Lazy-load live data when the user opens a connected OAuth service drawer
  // (respects 60s cache TTL, deduplicates in-flight calls, and never auto-retries after 429)
  useEffect(() => {
    if (!service || !service.requiresWorkspaceOAuth || !isWorkspaceConnected) return;
    void refreshServiceSummary(service.id);
  }, [service?.id, service?.requiresWorkspaceOAuth, isWorkspaceConnected, refreshServiceSummary]);

  if (!service) return null;

  const enabled = isServiceEnabled(service.id);
  const status = getServiceStatus(service.id);
  const statusMeta = STATUS_META[status];
  const StatusIcon = statusMeta.icon;
  const summary = summaries[service.id];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      {/* Backdrop Scrim */}
      <div
        className="fixed inset-0 bg-black/36 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Mobile Bottom Sheet / Desktop Right Slide-Over Material 3 Sheet */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="service-peek-title"
        className="animate-sheet-up sm:animate-drawer-right relative z-10 flex max-h-[88dvh] w-full flex-col rounded-t-[28px] border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] shadow-2xl sm:h-full sm:max-h-none sm:max-w-[440px] sm:rounded-l-[28px] sm:rounded-tr-none sm:border-l sm:border-t-0"
      >
        {/* Mobile Drag Handle Cue */}
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[var(--border-strong)] sm:hidden" aria-hidden="true" />

        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 pb-4 pt-3.5 sm:px-6 sm:pb-5 sm:pt-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${service.tintBg}`}
            >
              <GoogleServiceIcon serviceId={service.id} size={28} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="service-peek-title"
                  className="font-display truncate text-lg font-medium text-[var(--text-primary)]"
                >
                  {service.name}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.className}`}
                >
                  <StatusIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{statusMeta.label}</span>
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {service.categoryLabel}
                {summary?.lastSyncedAt ? ` · Synced ${summary.lastSyncedAt}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${service.name} details`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="workspace-scroll flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Manager Access Control Card */}
          <div className="flex items-center justify-between gap-4 rounded-[22px] bg-[var(--surface-tonal)] p-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {enabled ? 'Active for Manager' : 'Paused for Manager'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {enabled
                  ? `AI Manager can coordinate tasks using ${service.name}.`
                  : `AI Manager will skip ${service.name} until re-enabled.`}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label={`Manager access for ${service.name}`}
              onClick={() => toggleService(service.id)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                enabled ? 'bg-[var(--google-blue)]' : 'bg-[var(--border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                  enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Capability Description */}
          <div>
            <h3 className="font-display text-xs font-medium text-[var(--text-muted)]">
              Manager Capabilities
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {service.summary}
            </p>
          </div>

          {/* Live Items / Connection State Section */}
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-display text-xs font-medium text-[var(--text-muted)]">
                {service.requiresWorkspaceOAuth ? 'Recent Workspace Items' : 'Service Status'}
              </h3>
              {service.requiresWorkspaceOAuth && isWorkspaceConnected && (
                <button
                  type="button"
                  onClick={() => void refreshServiceSummary(service.id, { force: true })}
                  disabled={summary?.status === 'loading'}
                  aria-label={`Refresh ${service.name} items`}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--google-blue-strong)] transition-colors hover:bg-[var(--surface-tonal)] disabled:opacity-50 dark:text-[var(--google-blue)]"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${summary?.status === 'loading' ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              )}
            </div>

            {/* 1. Maps Grounding Ready */}
            {summary?.status === 'grounding_ready' && (
              <div className="rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-4">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Google Maps Grounding Ready
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  No separate Workspace sign-in is required for Google Maps. Ask the Manager for
                  routes, travel times, nearby places, or location coordination at any time.
                </p>
              </div>
            )}

            {/* 2. Enterprise Notice (Keep / Unconfigured Chat) */}
            {summary?.status === 'enterprise_notice' && (
              <div className="rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-4">
                <div className="flex items-start gap-2.5">
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--google-blue)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Workspace Configuration Note
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {summary.errorMessage || summary.summaryLine}
                    </p>
                    {summary.helpUrl && (
                      <a
                        href={summary.helpUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--google-blue-strong)] hover:underline dark:text-[var(--google-blue)]"
                      >
                        <span>{summary.helpLabel || 'Open Google Cloud Console'}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 3. Signed-out OAuth Service (Prompt to Connect) */}
            {service.requiresWorkspaceOAuth && !isWorkspaceConnected && summary?.status !== 'enterprise_notice' && (
              <div className="rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-5 text-center">
                <p className="font-display text-sm font-medium text-[var(--text-primary)]">
                  Connect Google Workspace to view {service.shortName}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Sign in with your Google account to inspect real recent items and live counts from{' '}
                  {service.name}.
                </p>
                <div className="mt-4 flex justify-center">
                  <GoogleSignInButton
                    onClick={() => void signInWithGoogle()}
                    isLoading={isSigningIn}
                    compact
                  />
                </div>
              </div>
            )}

            {/* 4. Loading Skeleton */}
            {service.requiresWorkspaceOAuth && isWorkspaceConnected && summary?.status === 'loading' && (
              <div className="space-y-2.5" aria-label="Loading recent items">
                {[0, 1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-3.5"
                  >
                    <div className="gemini-shimmer h-3.5 w-3/4 rounded-full" />
                    <div className="gemini-shimmer mt-2 h-2.5 w-1/2 rounded-full" />
                  </div>
                ))}
              </div>
            )}

            {/* 5. Rate-Limited State (HTTP 429 — No Auto-Retry) */}
            {service.requiresWorkspaceOAuth &&
              isWorkspaceConnected &&
              summary?.status === 'rate_limited' && (
                <button
                  type="button"
                  onClick={() => void refreshServiceSummary(service.id, { force: true })}
                  className="w-full rounded-[22px] border border-[#FBBC04]/35 bg-[#FEF7E0]/75 p-4 text-left transition-colors hover:bg-[#FEF7E0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] dark:bg-[#FBBC04]/12 dark:hover:bg-[#FBBC04]/18"
                >
                  <div className="flex items-start gap-2.5">
                    <PauseCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#B06000] dark:text-[#FDD663]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#7A4400] dark:text-[#FDD663]">
                        Paused briefly due to rate limit — click to retry
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#8C5000]/90 dark:text-[#FDD663]/80">
                        Automatic refreshes are paused to avoid rate limits. Click anywhere here when
                        you are ready to retry.
                      </p>
                    </div>
                  </div>
                </button>
              )}

            {/* 6. Error State */}
            {service.requiresWorkspaceOAuth && isWorkspaceConnected && summary?.status === 'error' && (
              <div className="rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-4">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EA4335]" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {summary.summaryLine}
                    </p>
                    {summary.errorMessage && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {summary.errorMessage}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => void refreshServiceSummary(service.id, { force: true })}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Try again</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 6. Real Empty State */}
            {service.requiresWorkspaceOAuth && isWorkspaceConnected && summary?.status === 'empty' && (
              <div className="rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-5 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Nothing recent in {service.shortName}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{summary.summaryLine}</p>
              </div>
            )}

            {/* 7. Live Populated Items */}
            {service.requiresWorkspaceOAuth &&
              isWorkspaceConnected &&
              summary?.status === 'loaded' &&
              summary.items.length > 0 && (
                <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)]">
                  {summary.items.map((item) => {
                    const content = (
                      <div className="flex items-start justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--surface-elevated)]">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                            {item.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                            {item.subtitle}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.timestamp && (
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                              {item.timestamp}
                            </span>
                          )}
                          {item.url && (
                            <ExternalLink
                              className="h-3.5 w-3.5 text-[var(--text-muted)]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </div>
                    );

                    return item.url ? (
                      <a
                        key={item.id}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--google-blue)]"
                      >
                        {content}
                      </a>
                    ) : (
                      <div key={item.id}>{content}</div>
                    );
                  })}
                </div>
              )}
          </div>
        </div>

        {/* Sticky Footer CTA: Ask Manager about [Service] */}
        <div className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-6 py-4">
          <button
            type="button"
            onClick={() => onAskManager(service.id)}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--google-blue)] px-5 font-display text-sm font-medium text-white shadow-xs transition-all duration-150 hover:opacity-92 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] dark:text-[#041E49]"
          >
            <GeminiSparkleIcon size={17} idSuffix={`peek-cta-${service.id}`} />
            <span>Ask Manager about {service.name}</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
