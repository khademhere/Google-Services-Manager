import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Loader2,
  PauseCircle,
  Search,
} from 'lucide-react';
import type { OrchestrationStep } from '../../types/chat';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface OrchestrationProgressStripProps {
  steps?: OrchestrationStep[];
  isStreaming?: boolean;
}

export const OrchestrationProgressStrip: React.FC<OrchestrationProgressStripProps> = ({
  steps = [],
  isStreaming = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (steps.length === 0) return null;

  const runningSteps = steps.filter((s) => s.status === 'running');
  const completedCount = steps.filter((s) => s.status === 'completed').length;
  const pausedCount = steps.filter((s) => s.status === 'paused').length;
  const isInFlight = runningSteps.length > 0 || (isStreaming && steps.some((s) => s.status === 'running'));

  // Active running strip: animated Gemini-style horizontal service pills stepping through calls
  if (isInFlight) {
    return (
      <div
        aria-label="Orchestration progress"
        className="mb-3.5 space-y-2.5 animate-view-enter"
      >
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/85 px-3 py-2.5">
          {steps.map((step, index) => (
            <React.Fragment key={step.id}>
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-200 ${
                  step.status === 'running'
                    ? 'border-[var(--google-blue)]/40 bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-2xs'
                    : step.status === 'paused'
                      ? 'border-[#FBBC04]/45 bg-[#FEF7E0]/80 text-[#8F5C00] dark:bg-[#FBBC04]/15 dark:text-[#FDD663]'
                      : step.status === 'error'
                        ? 'border-[#EA4335]/35 bg-[#FCE8E6]/75 text-[#A50E0E] dark:bg-[#EA4335]/15 dark:text-[#F2B8B5]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                {step.serviceId === 'search' ? (
                  <Search className="h-3.5 w-3.5 text-[var(--google-blue)]" aria-hidden="true" />
                ) : (
                  <GoogleServiceIcon serviceId={step.serviceId} size={14} />
                )}

                <span className={step.status === 'running' ? 'thinking-shimmer-text' : ''}>
                  {step.status === 'running'
                    ? step.label
                    : step.completedLabel || step.label}
                </span>

                {step.status === 'running' && (
                  <Loader2
                    className="h-3 w-3 animate-spin text-[var(--google-blue)]"
                    aria-hidden="true"
                  />
                )}
                {step.status === 'completed' && (
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-[#34A853]"
                    aria-hidden="true"
                  />
                )}
                {step.status === 'paused' && (
                  <PauseCircle
                    className="h-3.5 w-3.5 text-[#F9AB00]"
                    aria-hidden="true"
                  />
                )}
                {step.status === 'error' && (
                  <AlertCircle
                    className="h-3.5 w-3.5 text-[#EA4335]"
                    aria-hidden="true"
                  />
                )}
              </div>

              {index < steps.length - 1 && (
                <ChevronRight
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Smooth shimmer Action Card placeholders while service calls are in flight */}
        <div
          aria-hidden="true"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
        >
          {runningSteps.slice(0, 2).map((step) => (
            <div
              key={`skel-${step.id}`}
              className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/60 p-3.5"
            >
              <div className="flex items-center gap-2.5">
                <div className="skeleton-shimmer h-7 w-7 rounded-xl" />
                <div className="flex-1 space-y-1.5">
                  <div className="skeleton-shimmer h-3 w-2/3 rounded-full" />
                  <div className="skeleton-shimmer h-2.5 w-1/2 rounded-full" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Settled compact completed summary pill strip
  return (
    <div
      aria-label="Completed service orchestration summary"
      className="mb-3 animate-view-enter"
    >
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/75">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--surface-hover)]/50 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="flex items-center -space-x-1">
              {steps.slice(0, 5).map((step) => (
                <span
                  key={step.id}
                  className="flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)]"
                >
                  {step.serviceId === 'search' ? (
                    <Search className="h-3 w-3 text-[var(--google-blue)]" aria-hidden="true" />
                  ) : (
                    <GoogleServiceIcon serviceId={step.serviceId} size={12} />
                  )}
                </span>
              ))}
            </div>

            <span className="font-medium text-[var(--text-primary)]">
              Coordinated {steps.length} service step{steps.length === 1 ? '' : 's'}
            </span>

            <span className="text-[var(--text-muted)]">
              · {completedCount} ready
              {pausedCount > 0 ? ` · ${pausedCount} paused` : ''}
            </span>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
            <span>{isExpanded ? 'Hide' : 'Details'}</span>
            {isExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </button>

        {isExpanded && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-hairline)] px-3 py-2.5">
            {steps.map((step) => (
              <span
                key={step.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
              >
                {step.serviceId === 'search' ? (
                  <Search className="h-3 w-3 text-[var(--google-blue)]" aria-hidden="true" />
                ) : (
                  <GoogleServiceIcon serviceId={step.serviceId} size={13} />
                )}
                <span>{step.completedLabel || step.label}</span>
                {step.detail && (
                  <span className="text-[var(--text-muted)]">({step.detail})</span>
                )}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
