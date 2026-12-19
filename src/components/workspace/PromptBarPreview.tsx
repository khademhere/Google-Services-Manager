import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  Brain,
  Check,
  ImagePlus,
  Plus,
  X,
} from 'lucide-react';
import { GOOGLE_SERVICES } from '../../data/googleServices';
import { GoogleServiceId } from '../../types/workspace';
import { GeminiSparkleIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface PromptBarPreviewProps {
  value: string;
  onChange: (value: string) => void;
  selectedServices: GoogleServiceId[];
  onToggleServiceChip: (serviceId: GoogleServiceId) => void;
  highThinkingEnabled: boolean;
  onToggleHighThinking: () => void;
  voicePreviewActive: boolean;
  onToggleVoicePreview: () => void;
  onSubmitPreview: () => void;
  stagedNotice: string | null;
  onDismissNotice: () => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export const PromptBarPreview: React.FC<PromptBarPreviewProps> = ({
  value,
  onChange,
  selectedServices,
  onToggleServiceChip,
  highThinkingEnabled,
  onToggleHighThinking,
  voicePreviewActive,
  onToggleVoicePreview,
  onSubmitPreview,
  stagedNotice,
  onDismissNotice,
  textareaRef,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [isServicePickerOpen, setIsServicePickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isServicePickerOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setIsServicePickerOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsServicePickerOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isServicePickerOpen]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (value.trim()) {
        onSubmitPreview();
      }
    }
  };

  const selectedServiceObjects = GOOGLE_SERVICES.filter((svc) =>
    selectedServices.includes(svc.id)
  );
  const canSend = value.trim().length > 0;

  return (
    <div className="mx-auto w-full max-w-[820px]">
      {/* Staged Preview Banner (non-intrusive, dismissible) */}
      {stagedNotice && (
        <div
          role="status"
          className="animate-view-enter mb-3 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-4 py-2.5 text-xs text-[var(--text-secondary)]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <GeminiSparkleIcon size={16} idSuffix="staged-notice" className="shrink-0" />
            <span className="truncate sm:whitespace-normal">{stagedNotice}</span>
          </div>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss status message"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Voice Preview Bar (Slot ready for Live API Voice Conversation) */}
      {voicePreviewActive && (
        <div
          role="status"
          className="animate-view-enter mb-3 flex items-center justify-between gap-3 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-4 py-2 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-[#4285F4] via-[#9B72CB] to-[#D96570] text-white">
              <AudioLines className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="text-xs">
              <span className="font-medium text-[var(--text-primary)]">
                Live Voice slot armed
              </span>
              <span className="mx-1.5 text-[var(--text-muted)]">&middot;</span>
              <span className="text-[var(--text-secondary)]">
                Real-time Gemini voice streaming connects in a future step.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleVoicePreview}
            className="rounded-full px-3 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]"
          >
            Close
          </button>
        </div>
      )}

      {/* Main Floating Pill Prompt Container */}
      <div
        data-focused={isFocused}
        className="gemini-focus-ring gemini-focus-glow rounded-[28px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-3 shadow-[var(--shadow-prompt)] transition-all duration-200 focus-within:bg-[var(--surface-elevated)] sm:p-3.5"
      >
        <div className="px-2 pt-0.5">
          <label htmlFor="manager-prompt-input" className="sr-only">
            Ask Google Services Manager
          </label>
          <textarea
            id="manager-prompt-input"
            ref={textareaRef}
            rows={2}
            value={value}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask Google Services Manager to coordinate across Maps, Meet, Calendar, Gmail, or Drive..."
            className="h-[44px] max-h-32 w-full resize-none bg-transparent text-[15px] leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:h-[52px] sm:leading-relaxed"
          />
        </div>

        {/* Bottom Controls Row: High Thinking, Service Chips, Image Slot, Voice Button, Send */}
        <div className="mt-1.5 flex items-center justify-between gap-2 pt-1 sm:mt-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {/* High Thinking Toggle Pill */}
            <button
              type="button"
              onClick={onToggleHighThinking}
              aria-pressed={highThinkingEnabled}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                highThinkingEnabled
                  ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>High Thinking</span>
            </button>

            {/* Active Service Scope Chips */}
            {selectedServiceObjects.slice(0, 4).map((service) => (
              <button
                key={service.id}
                type="button"
                onClick={() => onToggleServiceChip(service.id)}
                title={`Remove ${service.name} from prompt scope`}
                aria-label={`Remove ${service.name} chip`}
                className="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] pl-2 pr-2.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
              >
                <GoogleServiceIcon serviceId={service.id} size={15} />
                <span>{service.shortName}</span>
                <X
                  className="h-3 w-3 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-primary)]"
                  aria-hidden="true"
                />
              </button>
            ))}

            {selectedServiceObjects.length > 4 && (
              <span className="shrink-0 px-1.5 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                +{selectedServiceObjects.length - 4}
              </span>
            )}

            {/* Add / Pick Google Service Popover Trigger */}
            <div ref={pickerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsServicePickerOpen((prev) => !prev)}
                aria-expanded={isServicePickerOpen}
                aria-label="Add or remove Google services for this prompt"
                className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-[var(--border-strong)] px-2.5 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Services</span>
              </button>

              {isServicePickerOpen && (
                <div
                  role="dialog"
                  aria-label="Select Google services for prompt"
                  className="animate-popover-enter absolute bottom-10 left-0 z-40 w-[264px] rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-2 shadow-[var(--shadow-popover)]"
                >
                  <p className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                    Scope services for this prompt
                  </p>
                  <div className="workspace-scroll max-h-56 space-y-0.5 overflow-y-auto">
                    {GOOGLE_SERVICES.map((svc) => {
                      const active = selectedServices.includes(svc.id);
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => onToggleServiceChip(svc.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[var(--surface-tonal)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <GoogleServiceIcon serviceId={svc.id} size={16} />
                            <span>{svc.name}</span>
                          </span>
                          {active && (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--google-blue)]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Action Controls: Attach Image Slot, Gemini Voice Button, Send Button */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChange(
                  value
                    ? value
                    : 'Analyze an uploaded screenshot or document and save summary notes to Google Drive.'
                )
              }
              title="Attach image (analysis connects in next step)"
              aria-label="Attach image"
              className="hidden h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:inline-flex"
            >
              <ImagePlus className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            {/* Gemini-style Voice Button */}
            <button
              type="button"
              onClick={onToggleVoicePreview}
              aria-pressed={voicePreviewActive}
              aria-label="Start Live Voice conversation"
              title="Live Voice Conversation"
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:px-3.5 ${
                voicePreviewActive
                  ? 'bg-gradient-to-r from-[#4285F4] via-[#9B72CB] to-[#D96570] text-white shadow-sm'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <AudioLines className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Voice</span>
            </button>

            {/* Primary Send Button */}
            <button
              type="button"
              onClick={onSubmitPreview}
              disabled={!canSend}
              aria-label="Stage prompt"
              title="Stage prompt"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                canSend
                  ? 'bg-[var(--google-blue)] text-white hover:opacity-90 dark:text-[#041E49]'
                  : 'cursor-not-allowed bg-[var(--surface-hover)] text-[var(--text-muted)] opacity-70'
              }`}
            >
              <ArrowUp className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <p className="mt-2.5 hidden text-center text-[11px] text-[var(--text-muted)] sm:block">
        Workspace Shell Preview &middot; Live Gemini reasoning, multi-service actions, and voice streaming plug in next.
      </p>
    </div>
  );
};
