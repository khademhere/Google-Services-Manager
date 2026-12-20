import React, { useEffect, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import type { RoutineDraftInput } from '../../hooks/useSmartRoutines';
import type { SmartRoutine } from '../../types/chat';
import type { GoogleServiceId } from '../../types/workspace';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface RoutineEditorModalProps {
  isOpen: boolean;
  editingRoutine: SmartRoutine | null;
  onClose: () => void;
  onSave: (draft: RoutineDraftInput, editingId?: string) => void;
}

export const RoutineEditorModal: React.FC<RoutineEditorModalProps> = ({
  isOpen,
  editingRoutine,
  onClose,
  onSave,
}) => {
  const { services, enabledServiceIds } = useServices();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [triggerPhrase, setTriggerPhrase] = useState('');
  const [selectedServices, setSelectedServices] = useState<GoogleServiceId[]>([
    'calendar',
    'gmail',
  ]);
  const [instructions, setInstructions] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingRoutine) {
      setName(editingRoutine.name);
      setDescription(editingRoutine.description);
      setTriggerPhrase(editingRoutine.triggerPhrase);
      setSelectedServices(editingRoutine.serviceIds);
      setInstructions(editingRoutine.instructions);
    } else {
      setName('');
      setDescription('');
      setTriggerPhrase('');
      setSelectedServices(['calendar', 'gmail', 'tasks']);
      setInstructions('');
    }
    setValidationError(null);
  }, [editingRoutine, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleService = (serviceId: GoogleServiceId) => {
    setSelectedServices((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId]
    );
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setValidationError('Please enter a routine name.');
      return;
    }
    if (!instructions.trim()) {
      setValidationError('Please enter prompt instructions for the AI Manager.');
      return;
    }
    if (selectedServices.length === 0) {
      setValidationError('Select at least one target Google service.');
      return;
    }

    onSave(
      {
        name: name.trim(),
        description:
          description.trim() || `Coordinates ${selectedServices.join(', ')} in one run.`,
        triggerPhrase: triggerPhrase.trim() || `Run ${name.trim()}`,
        serviceIds: selectedServices,
        instructions: instructions.trim(),
      },
      editingRoutine?.id
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="routine-editor-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-xs"
      />

      {/* Material 3 Dialog Surface */}
      <form
        onSubmit={handleSubmit}
        className="animate-popover-enter relative z-10 flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[28px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]">
              <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="routine-editor-title"
                className="font-display text-lg font-medium text-[var(--text-primary)]"
              >
                {editingRoutine ? 'Edit Smart Routine' : 'New Smart Routine'}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Trigger by clicking Run Now, typing, or speaking in Live Voice.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close routine editor"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Form Fields */}
        <div className="workspace-scroll space-y-4 overflow-y-auto px-6 py-5">
          {validationError && (
            <div
              role="alert"
              className="rounded-2xl border border-[#EA4335]/30 bg-[#FCE8E6]/70 px-4 py-2.5 text-xs font-medium text-[#A50E0E] dark:bg-[#EA4335]/15 dark:text-[#F2B8B5]"
            >
              {validationError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="routine-name-input"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Routine Name
              </label>
              <input
                id="routine-name-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setValidationError(null);
                }}
                placeholder="e.g., Morning Standup Brief"
                maxLength={64}
                className="h-10 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--google-blue)] focus:bg-[var(--surface-canvas)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="routine-trigger-input"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Voice / Text Trigger Phrase
              </label>
              <input
                id="routine-trigger-input"
                type="text"
                value={triggerPhrase}
                onChange={(e) => setTriggerPhrase(e.target.value)}
                placeholder={name.trim() ? `Run ${name.trim()}` : 'e.g., Run Plan My Day'}
                maxLength={80}
                className="h-10 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--google-blue)] focus:bg-[var(--surface-canvas)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="routine-desc-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Short Description
            </label>
            <input
              id="routine-desc-input"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="One-line summary shown on the Routine card"
              maxLength={180}
              className="h-10 w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--google-blue)] focus:bg-[var(--surface-canvas)] focus:outline-none"
            />
          </div>

          {/* Target Google Services Multi-Select */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Target Google Services ({selectedServices.length} selected)
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Paused services are safely skipped at runtime
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {services.map((svc) => {
                const isSelected = selectedServices.includes(svc.id);
                const isPaused = !enabledServiceIds.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => toggleService(svc.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                      isSelected
                        ? 'border-[var(--google-blue)]/40 bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-tonal)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                    } ${isPaused ? 'opacity-70' : ''}`}
                  >
                    <GoogleServiceIcon serviceId={svc.id} size={14} />
                    <span>{svc.shortName}</span>
                    {isPaused && (
                      <span className="text-[10px] opacity-75">(Paused)</span>
                    )}
                    {isSelected && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prompt Instructions */}
          <div>
            <label
              htmlFor="routine-instructions-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Manager Prompt Instructions
            </label>
            <textarea
              id="routine-instructions-input"
              rows={4}
              value={instructions}
              onChange={(e) => {
                setInstructions(e.target.value);
                setValidationError(null);
              }}
              placeholder="Describe what the Manager should check, summarize, or draft across the selected Google services..."
              className="workspace-scroll w-full resize-none rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--google-blue)] focus:bg-[var(--surface-canvas)] focus:outline-none"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center rounded-full px-4 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--google-blue)] px-5 text-sm font-medium text-white transition-opacity hover:opacity-90 dark:text-[#041E49]"
          >
            <span>{editingRoutine ? 'Save Changes' : 'Create Routine'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
