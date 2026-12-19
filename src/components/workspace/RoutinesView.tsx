import React from 'react';
import { Clock, Repeat } from 'lucide-react';
import { RoutineTemplate } from '../../types/workspace';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface RoutinesViewProps {
  routines: RoutineTemplate[];
  onToggleRoutine: (routineId: string) => void;
  onJumpHome: () => void;
}

export const RoutinesView: React.FC<RoutinesViewProps> = ({
  routines,
  onToggleRoutine,
  onJumpHome,
}) => {
  return (
    <div className="animate-view-enter workspace-scroll h-full overflow-y-auto px-4 py-7 sm:px-8 sm:py-9">
      <div className="mx-auto max-w-[960px]">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[28px]">
              Routines
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Automate recurring briefings and multi-app coordination across Calendar, Gmail,
              Drive, and Maps. Custom triggers and execution schedules arrive in upcoming steps.
            </p>
          </div>
          <button
            type="button"
            onClick={onJumpHome}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--surface-fab)] px-5 text-xs font-medium whitespace-nowrap text-[var(--text-on-fab)] transition-colors hover:bg-[var(--surface-fab-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
          >
            <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Draft in Manager Home</span>
          </button>
        </div>

        {/* Preview Template Cards */}
        <div className="mt-7 space-y-3.5">
          {routines.map((routine) => (
            <div
              key={routine.id}
              className="flex flex-col justify-between gap-4 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-5 transition-colors duration-150 hover:bg-[var(--surface-elevated)] sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{routine.schedule}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>{routine.enabled ? 'Armed for preview' : 'Paused'}</span>
                </div>

                <h2 className="mt-1.5 font-display text-base font-medium text-[var(--text-primary)]">
                  {routine.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {routine.summary}
                </p>

                <div className="mt-3.5 flex items-center gap-2">
                  <div className="flex items-center -space-x-1">
                    {routine.serviceIds.map((svcId) => (
                      <span
                        key={svcId}
                        className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)]"
                      >
                        <GoogleServiceIcon serviceId={svcId} size={14} />
                      </span>
                    ))}
                  </div>
                  <span className="text-[11px] capitalize text-[var(--text-muted)]">
                    {routine.serviceIds.join(' · ')}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3 self-end sm:self-center">
                <button
                  type="button"
                  role="switch"
                  aria-checked={routine.enabled}
                  aria-label={`Toggle ${routine.title}`}
                  onClick={() => onToggleRoutine(routine.id)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                    routine.enabled
                      ? 'bg-[var(--google-blue)]'
                      : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                      routine.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
