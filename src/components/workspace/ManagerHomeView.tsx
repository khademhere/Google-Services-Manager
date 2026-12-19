import React, { useEffect, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { STARTER_PROMPTS } from '../../data/googleServices';
import { GoogleServiceId, StarterPromptCard } from '../../types/workspace';
import { GeminiSparkleIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';
import { PromptBarPreview } from './PromptBarPreview';

interface ManagerHomeViewProps {
  promptDraft: string;
  onPromptDraftChange: (value: string) => void;
  selectedPromptServices: GoogleServiceId[];
  onTogglePromptServiceChip: (serviceId: GoogleServiceId) => void;
  highThinkingEnabled: boolean;
  onToggleHighThinking: () => void;
  voicePreviewActive: boolean;
  onToggleVoicePreview: () => void;
  stagedSubmissionNotice: string | null;
  onDismissNotice: () => void;
  onSubmitPromptPreview: () => void;
  onApplyStarter: (starter: StarterPromptCard) => void;
  promptFocusSignal?: number;
  /** Extension slot for live Gemini thread in upcoming steps */
  threadSlot?: React.ReactNode;
}

export const ManagerHomeView: React.FC<ManagerHomeViewProps> = ({
  promptDraft,
  onPromptDraftChange,
  selectedPromptServices,
  onTogglePromptServiceChip,
  highThinkingEnabled,
  onToggleHighThinking,
  voicePreviewActive,
  onToggleVoicePreview,
  stagedSubmissionNotice,
  onDismissNotice,
  onSubmitPromptPreview,
  onApplyStarter,
  promptFocusSignal = 0,
  threadSlot,
}) => {
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (promptFocusSignal > 0) {
      window.requestAnimationFrame(() => {
        promptTextareaRef.current?.focus();
      });
    }
  }, [promptFocusSignal]);

  const handleStarterClick = (starter: StarterPromptCard) => {
    onApplyStarter(starter);
    window.requestAnimationFrame(() => {
      promptTextareaRef.current?.focus();
    });
  };

  return (
    <div className="animate-view-enter flex h-full flex-col justify-between">
      {/* Scrollable Center Canvas */}
      <div className="workspace-scroll flex-1 overflow-y-auto px-4 pb-6 pt-6 sm:px-8 sm:pt-12">
        <div className="mx-auto flex max-w-[820px] flex-col">
          {threadSlot ? (
            threadSlot
          ) : (
            <>
              {/* Centered Gemini-Style Welcome Header */}
              <section className="mx-auto max-w-[680px] text-center">
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-tonal)] sm:mb-5 sm:h-12 sm:w-12">
                  <GeminiSparkleIcon size={28} animated idSuffix="hero" />
                </div>

                <h1 className="font-display text-balance text-[clamp(1.65rem,3.6vw,2.75rem)] font-medium leading-[1.16] tracking-[-0.025em]">
                  <span className="gemini-text-gradient">
                    Hello, what should we handle across Google today?
                  </span>
                </h1>

                <p className="mx-auto mt-3 max-w-[540px] text-sm leading-relaxed text-[var(--text-secondary)] sm:mt-3.5 sm:text-[15px]">
                  Talk or type to coordinate routes, meetings, emails, documents, and workspace
                  updates from one unified Google Manager.
                </p>
              </section>

              {/* 4 Clean Google-Style Starter Suggestion Cards */}
              <section aria-label="Suggested workspace starters" className="mt-7 sm:mt-12">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter.id}
                      type="button"
                      onClick={() => handleStarterClick(starter)}
                      className="group flex flex-col justify-between rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-4 text-left transition-all duration-200 ease-[var(--ease-m3-emphasized)] hover:-translate-y-0.5 hover:bg-[var(--surface-elevated)] hover:shadow-[var(--shadow-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:p-4.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="font-display text-[15px] font-medium leading-snug text-[var(--text-primary)]">
                          {starter.title}
                        </h2>
                        <ArrowUpRight
                          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--google-blue)]"
                          aria-hidden="true"
                        />
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {starter.subtitle}
                      </p>

                      <div className="mt-4 flex items-center gap-2">
                        <div className="flex items-center -space-x-1">
                          {starter.serviceIds.map((svcId) => (
                            <span
                              key={svcId}
                              className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)]"
                            >
                              <GoogleServiceIcon serviceId={svcId} size={14} />
                            </span>
                          ))}
                        </div>
                        <span className="text-[11px] font-medium capitalize text-[var(--text-muted)]">
                          {starter.serviceIds.join(' · ')}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Floating Bottom Pill Prompt Bar */}
      <div className="shrink-0 bg-[var(--surface-canvas)] px-4 pb-3.5 pt-2 sm:px-8 sm:pb-6">
        <PromptBarPreview
          value={promptDraft}
          onChange={onPromptDraftChange}
          selectedServices={selectedPromptServices}
          onToggleServiceChip={onTogglePromptServiceChip}
          highThinkingEnabled={highThinkingEnabled}
          onToggleHighThinking={onToggleHighThinking}
          voicePreviewActive={voicePreviewActive}
          onToggleVoicePreview={onToggleVoicePreview}
          onSubmitPreview={onSubmitPromptPreview}
          stagedNotice={stagedSubmissionNotice}
          onDismissNotice={onDismissNotice}
          textareaRef={promptTextareaRef}
        />
      </div>
    </div>
  );
};
