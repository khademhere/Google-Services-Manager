import React, { useState } from 'react';
import {
  Clock,
  Mic,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import type { RoutineDraftInput } from '../../hooks/useSmartRoutines';
import type { SmartRoutine } from '../../types/chat';
import { STARTER_SMART_ROUTINES, getServiceLabel } from '../../utils/workspaceContext';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';
import { RoutineEditorModal } from './RoutineEditorModal';

interface RoutinesViewProps {
  routines: SmartRoutine[];
  isRunningTurn: boolean;
  activeRoutineName?: string | null;
  onRunRoutine: (routine: SmartRoutine) => void;
  onCreateRoutine: (draft: RoutineDraftInput) => void;
  onUpdateRoutine: (routineId: string, draft: RoutineDraftInput) => void;
  onDeleteRoutine: (routineId: string) => void;
  onRestoreStarters: () => void;
}

function formatLastRun(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const RoutinesView: React.FC<RoutinesViewProps> = ({
  routines,
  isRunningTurn,
  activeRoutineName = null,
  onRunRoutine,
  onCreateRoutine,
  onUpdateRoutine,
  onDeleteRoutine,
  onRestoreStarters,
}) => {
  const { enabledServiceIds } = useServices();
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<SmartRoutine | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const missingStarterCount = STARTER_SMART_ROUTINES.filter(
    (starter) => !routines.some((r) => r.id === starter.id)
  ).length;

  const openCreateModal = () => {
    setEditingRoutine(null);
    setIsEditorOpen(true);
  };

  const openEditModal = (routine: SmartRoutine) => {
    setEditingRoutine(routine);
    setIsEditorOpen(true);
  };

  const handleSave = (draft: RoutineDraftInput, editingId?: string) => {
    if (editingId) {
      onUpdateRoutine(editingId, draft);
    } else {
      onCreateRoutine(draft);
    }
  };

  return (
    <div className="animate-view-enter workspace-scroll h-full overflow-y-auto px-4 py-7 sm:px-8 sm:py-9">
      <div className="mx-auto max-w-[1040px]">
        {/* Header Bar */}
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-2xl font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[28px]">
              Smart Routines
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Run coordinated multi-service workflows with one click, by typing their name, or by
              speaking a trigger phrase in Live Voice. Routines run only when you invoke them.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {missingStarterCount > 0 && (
              <button
                type="button"
                onClick={onRestoreStarters}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-4 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restore Starters</span>
              </button>
            )}

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--surface-fab)] px-5 font-display text-xs font-medium whitespace-nowrap text-[var(--text-on-fab)] transition-colors hover:bg-[var(--surface-fab-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Routine</span>
            </button>
          </div>
        </div>

        {/* Routines Card Grid */}
        {routines.length > 0 ? (
          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2">
            {routines.map((routine, index) => {
              const pausedInRoutine = routine.serviceIds.filter(
                (id) => !enabledServiceIds.includes(id)
              );
              const activeInRoutine = routine.serviceIds.filter((id) =>
                enabledServiceIds.includes(id)
              );
              const lastRun = formatLastRun(routine.lastRunAt);
              const isConfirmingDelete = confirmDeleteId === routine.id;
              const isThisRoutineRunning =
                isRunningTurn &&
                Boolean(activeRoutineName) &&
                activeRoutineName?.toLowerCase() === routine.name.toLowerCase();

              return (
                <article
                  key={routine.id}
                  data-active={isThisRoutineRunning}
                  style={{ animationDelay: `${Math.min(index * 45, 220)}ms` }}
                  className={`animate-card-enter gemini-active-ring gemini-active-glow flex flex-col justify-between rounded-[24px] border p-5 transition-all duration-200 ease-[var(--ease-m3-emphasized)] hover:-translate-y-0.5 hover:bg-[var(--surface-elevated)] hover:shadow-[var(--shadow-card-hover)] ${
                    isThisRoutineRunning
                      ? 'border-transparent bg-[var(--surface-elevated)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-tonal)]'
                  }`}
                >
                  <div>
                    {/* Top Row: Voice/Text Trigger Chip & Last Run / Active State */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        title="Say or type this phrase to run the routine automatically"
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                      >
                        <Mic className="h-3 w-3 text-[var(--gemini-mid)]" aria-hidden="true" />
                        <span>&ldquo;{routine.triggerPhrase}&rdquo;</span>
                      </span>

                      {isThisRoutineRunning ? (
                        <span className="thinking-shimmer-text inline-flex items-center gap-1 text-[11px] font-semibold">
                          Running now...
                        </span>
                      ) : lastRun ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>Last run {lastRun}</span>
                        </span>
                      ) : null}
                    </div>

                    {/* Title & Description */}
                    <h2 className="mt-3 font-display text-[17px] font-medium text-[var(--text-primary)]">
                      {routine.name}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {routine.description}
                    </p>

                    {/* Tagged Google Services */}
                    <div className="mt-4 flex flex-wrap items-center gap-1.5">
                      {routine.serviceIds.map((svcId) => {
                        const isPaused = !enabledServiceIds.includes(svcId);
                        return (
                          <span
                            key={svcId}
                            title={
                              isPaused
                                ? `${getServiceLabel(svcId)} is paused — will be skipped cleanly`
                                : getServiceLabel(svcId)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1 text-[11px] font-medium ${
                              isPaused
                                ? 'text-[var(--text-muted)] line-through opacity-60'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            <GoogleServiceIcon serviceId={svcId} size={13} />
                            <span className="capitalize">{svcId}</span>
                          </span>
                        );
                      })}
                    </div>

                    {pausedInRoutine.length > 0 && (
                      <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
                        {pausedInRoutine.map((id) => getServiceLabel(id)).join(', ')}{' '}
                        {pausedInRoutine.length === 1 ? 'is' : 'are'} paused and will be skipped
                        automatically.
                      </p>
                    )}
                  </div>

                  {/* Card Action Bar: Run Now, Edit, Delete */}
                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3.5">
                    <button
                      type="button"
                      disabled={isRunningTurn || activeInRoutine.length === 0}
                      onClick={() => onRunRoutine(routine)}
                      aria-label={`Run Now ${routine.name}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-4 text-xs font-medium text-white transition-all hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 dark:text-[#041E49]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Run Now</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(routine)}
                        aria-label={`Edit ${routine.name}`}
                        title="Edit routine"
                        className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteRoutine(routine.id);
                              setConfirmDeleteId(null);
                            }}
                            className="inline-flex h-8 items-center rounded-full bg-[#EA4335] px-3 text-xs font-medium text-white hover:bg-[#D93025]"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex h-8 items-center rounded-full px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(routine.id)}
                          aria-label={`Delete ${routine.name}`}
                          title="Delete routine"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[#FCE8E6] hover:text-[#C5221F] dark:hover:bg-[#EA4335]/15 dark:hover:text-[#F28B82]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-8 rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-6 py-12 text-center">
            <p className="font-display text-base font-medium text-[var(--text-primary)]">
              No routines saved yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Create your first custom routine or restore the 4 starter Google Workspace routines.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-4 text-xs font-medium text-white dark:text-[#041E49]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Routine</span>
              </button>
              <button
                type="button"
                onClick={onRestoreStarters}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-4 text-xs font-medium text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restore Starters</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Routine Modal */}
      <RoutineEditorModal
        isOpen={isEditorOpen}
        editingRoutine={editingRoutine}
        onClose={() => setIsEditorOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
};
