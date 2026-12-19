import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  LogOut,
  PauseCircle,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import { SERVICE_CATEGORY_FILTERS } from '../../data/googleServices';
import {
  GoogleServiceId,
  ServiceCategory,
  ServiceConnectionStatus,
} from '../../types/workspace';
import { filterServices } from '../../utils/workspaceLogic';
import { GoogleSignInButton } from '../common/GoogleSignInButton';
import { GoogleGIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface ConnectedServicesViewProps {
  onInspectService: (serviceId: GoogleServiceId) => void;
}

const STATUS_BADGE_STYLES: Record<
  ServiceConnectionStatus,
  {
    label: string;
    className: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  connected: {
    label: 'Connected',
    className: 'bg-[#E6F4EA] text-[#137333] dark:bg-[#34A853]/18 dark:text-[#81C995]',
    icon: CheckCircle2,
  },
  ready: {
    label: 'Ready',
    className: 'bg-[#E8F0FE] text-[#1967D2] dark:bg-[#4285F4]/18 dark:text-[#8AB4F8]',
    icon: Sparkles,
  },
  paused: {
    label: 'Paused',
    className: 'bg-[var(--surface-hover)] text-[var(--text-secondary)]',
    icon: PauseCircle,
  },
};

export const ConnectedServicesView: React.FC<ConnectedServicesViewProps> = ({
  onInspectService,
}) => {
  const {
    services,
    groundingSources,
    activeCount,
    totalCount,
    user,
    isWorkspaceConnected,
    isCheckingAuth,
    isSigningIn,
    isRefreshingAll,
    authNotice,
    summaries,
    clearAuthNotice,
    signInWithGoogle,
    signOutWorkspace,
    toggleService,
    isServiceEnabled,
    getServiceStatus,
    refreshServiceSummary,
    refreshAllSummaries,
  } = useServices();

  const [category, setCategory] = useState<ServiceCategory>('all');
  const [query, setQuery] = useState('');

  const filteredServices = useMemo(
    () => filterServices(services, category, query),
    [services, category, query]
  );

  return (
    <div className="animate-view-enter workspace-scroll h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-[1120px]">
        {/* Page Heading + Live Active Counter */}
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[28px]">
              Connected Services
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">
              Connect your Google Workspace account and control exactly which services the AI
              Manager can access.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm text-[var(--text-secondary)]">
            <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {activeCount} of {totalCount}
            </span>
            <span>Services Active</span>
          </div>
        </div>

        {/* Workspace Auth Header Banner Card */}
        <section
          aria-label="Google Workspace connection"
          className="mt-5 rounded-[28px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-5 sm:p-6"
        >
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="min-w-0 flex-1">
              {isWorkspaceConnected && user ? (
                <div className="flex items-center gap-3.5">
                  <div className="google-avatar-ring shrink-0 rounded-full p-[2px]">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'Google Account'}
                        referrerPolicy="no-referrer"
                        className="h-11 w-11 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--google-blue)] font-display text-base font-semibold text-white">
                        {(user.displayName || user.email || 'G')[0].toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display truncate text-base font-medium text-[var(--text-primary)]">
                        {user.displayName || 'Google Workspace Connected'}
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[11px] font-medium text-[#137333] dark:bg-[#34A853]/18 dark:text-[#81C995]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Live Sync Active</span>
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                      {user.email} &middot; Authorized for Workspace summaries &amp; Service Peek
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  <h2 className="font-display text-base font-medium text-[var(--text-primary)] sm:text-[17px]">
                    Connect your Google Workspace account
                  </h2>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]">
                    Sign in once to fetch live summaries and recent items across Gmail, Calendar,
                    Meet, Chat, Contacts, Drive, Docs, Sheets, Slides, Forms, and Tasks. Access
                    tokens stay in memory only.
                  </p>
                </div>
              )}

              {/* Compact Live Grounding Badges */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  Live Grounding:
                </span>
                {groundingSources.map((source) => (
                  <span
                    key={source.id}
                    title={source.description}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]"
                  >
                    {source.id === 'search_data' ? (
                      <GoogleGIcon size={14} />
                    ) : (
                      <GoogleServiceIcon serviceId="maps" size={14} />
                    )}
                    <span>{source.label}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Right Auth Actions */}
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              {isWorkspaceConnected ? (
                <>
                  <button
                    type="button"
                    onClick={() => void refreshAllSummaries({ force: true })}
                    disabled={isRefreshingAll}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isRefreshingAll ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isRefreshingAll ? 'Syncing...' : 'Refresh all'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutWorkspace()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Disconnect</span>
                  </button>
                </>
              ) : (
                <GoogleSignInButton
                  onClick={() => void signInWithGoogle()}
                  isLoading={isSigningIn || isCheckingAuth}
                />
              )}
            </div>
          </div>

          {/* Inline Auth Error / Notice */}
          {authNotice && (
            <div
              role="alert"
              className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#EA4335]/30 bg-[#FCE8E6]/60 px-4 py-2.5 text-xs text-[#A50E0E] dark:bg-[#EA4335]/15 dark:text-[#F2B8B5]"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{authNotice}</span>
              </div>
              <button
                type="button"
                onClick={clearAuthNotice}
                aria-label="Dismiss authentication message"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-black/10"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>

        {/* Filter Bar: Pill Category Chips + Quick Search */}
        <div className="mt-6 flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div
            role="tablist"
            aria-label="Filter Google services by category"
            className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-[var(--surface-tonal)] p-1 sm:rounded-full"
          >
            {SERVICE_CATEGORY_FILTERS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(tab.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium whitespace-nowrap transition-all duration-150 ease-[var(--ease-m3-emphasized)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                    active
                      ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)] shadow-2xs'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex h-10 w-full items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 transition-colors focus-within:border-[var(--google-blue)] focus-within:bg-[var(--surface-elevated)] md:w-[270px]">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter services..."
              aria-label="Filter Google services"
              className="w-full min-w-0 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear service filter"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Modular Service Cards Grid */}
        {filteredServices.length > 0 ? (
          <div className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {filteredServices.map((service, index) => {
              const enabled = isServiceEnabled(service.id);
              const status = getServiceStatus(service.id);
              const badge = STATUS_BADGE_STYLES[status];
              const BadgeIcon = badge.icon;
              const summary = summaries[service.id];
              const isLoading = summary?.status === 'loading';

              return (
                <article
                  key={service.id}
                  style={{ animationDelay: `${Math.min(index * 28, 280)}ms` }}
                  className={`animate-card-enter group flex flex-col justify-between rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-5 transition-all duration-200 ease-[var(--ease-m3-emphasized)] hover:-translate-y-0.5 hover:bg-[var(--surface-elevated)] hover:shadow-[var(--shadow-card-hover)] ${
                    !enabled ? 'opacity-80' : ''
                  }`}
                >
                  <div>
                    {/* Top Row: Icon + Name + Toggle Switch */}
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onInspectService(service.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] rounded-xl"
                      >
                        <span
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-150 group-hover:scale-105 ${service.tintBg}`}
                        >
                          <GoogleServiceIcon serviceId={service.id} size={24} />
                        </span>
                        <div className="min-w-0">
                          <h2 className="font-display truncate text-[15px] font-medium text-[var(--text-primary)]">
                            {service.name}
                          </h2>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                            >
                              <BadgeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{badge.label}</span>
                            </span>
                            <span className="truncate text-[11px] text-[var(--text-muted)]">
                              {service.categoryLabel}
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Material 3 Toggle Switch */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`Toggle ${service.name} for Manager`}
                        title={enabled ? 'Active for Manager' : 'Paused'}
                        onClick={() => toggleService(service.id)}
                        className={`relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                          enabled ? 'bg-[var(--google-blue)]' : 'bg-[var(--border-strong)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                            enabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* 1-Line Capability Summary */}
                    <p className="mt-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {service.summary}
                    </p>
                  </div>

                  {/* Contextual Live Summary & Inspect Action */}
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3.5">
                    <div className="min-w-0 flex-1">
                      {isLoading ? (
                        <div
                          aria-label={`Loading ${service.name} summary`}
                          className="skeleton-shimmer h-3.5 w-4/5 rounded-full"
                        />
                      ) : enabled && summary?.status === 'rate_limited' ? (
                        <button
                          type="button"
                          onClick={() => void refreshServiceSummary(service.id, { force: true })}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#FEF7E0] px-2.5 py-0.5 text-left text-[11px] font-medium text-[#B06000] transition-colors hover:bg-[#FEEFC3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] dark:bg-[#FBBC04]/15 dark:text-[#FDD663] dark:hover:bg-[#FBBC04]/25"
                          title="Paused briefly due to rate limit — click to retry"
                        >
                          <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            Paused briefly due to rate limit — click to retry
                          </span>
                        </button>
                      ) : (
                        <p
                          className="truncate text-[11px] text-[var(--text-muted)]"
                          title={summary?.summaryLine || service.readyPreview}
                        >
                          {enabled
                            ? summary?.summaryLine || service.readyPreview
                            : 'Paused — excluded from Manager context'}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {isWorkspaceConnected && service.requiresWorkspaceOAuth && enabled && (
                        <button
                          type="button"
                          onClick={() => void refreshServiceSummary(service.id, { force: true })}
                          disabled={isLoading}
                          aria-label={`Refresh ${service.name}`}
                          title={`Refresh ${service.name}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onInspectService(service.id)}
                        aria-label={`Inspect ${service.name}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap text-[var(--google-blue-strong)] transition-colors hover:bg-[var(--surface-active-pill)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] dark:text-[var(--google-blue)]"
                      >
                        <span>Inspect</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-8 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-6 py-12 text-center">
            <p className="font-display text-base font-medium text-[var(--text-primary)]">
              No matching Google services
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Try clearing your search or switching back to All.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setQuery('');
              }}
              className="mt-4 rounded-full bg-[var(--surface-active-pill)] px-4 py-2 text-xs font-medium text-[var(--text-on-active-pill)]"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
