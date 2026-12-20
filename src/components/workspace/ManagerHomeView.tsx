import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, ImagePlus } from 'lucide-react';
import { STARTER_PROMPTS } from '../../data/googleServices';
import type {
  ChatImageAttachment,
  ChatMessage,
  ManagerActionCard,
  SessionContextSnapshot,
} from '../../types/chat';
import type { GoogleServiceId, StarterPromptCard } from '../../types/workspace';
import type { PendingConfirmationRequest } from '../chat/ActionConfirmationModal';
import { ChatThread } from '../chat/ChatThread';
import { GeminiSparkleIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';
import { ManagerPromptBar } from './ManagerPromptBar';
import { SessionContextBar } from './SessionContextBar';

interface ManagerHomeViewProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  activeRoutineName?: string | null;
  promptDraft: string;
  onPromptDraftChange: (value: string) => void;
  selectedPromptServices: GoogleServiceId[];
  onTogglePromptServiceChip: (serviceId: GoogleServiceId) => void;
  highThinkingEnabled: boolean;
  onToggleHighThinking: () => void;
  attachments: ChatImageAttachment[];
  onAddImageFiles: (files: File[]) => void;
  onRemoveAttachment: (attachmentId: string) => void;
  attachmentError: string | null;
  onDismissAttachmentError: () => void;
  statusNotice: string | null;
  onDismissNotice: () => void;
  onSendMessage: () => void;
  onStopStreaming: () => void;
  onRegenerateMessage: (messageId: string) => void;
  onSendStarter: (starter: StarterPromptCard) => void;
  promptFocusSignal?: number;
  onRequestConfirmation?: (req: PendingConfirmationRequest) => void;
  onRecordActivity?: (entry: {
    serviceId: GoogleServiceId;
    actionLabel: string;
    status: 'completed' | 'draft' | 'paused' | 'error';
    detail: string;
    url?: string;
  }) => void;
  renderActionCard?: (card: ManagerActionCard) => React.ReactNode;
  isVoiceOpen?: boolean;
  isVoiceActive?: boolean;
  miniVoiceBar?: React.ReactNode;
  onStartOrToggleVoice?: () => void;
  sessionTitle?: string;
  sessionContext?: SessionContextSnapshot;
  onInspectService?: (serviceId: GoogleServiceId) => void;
}

export const ManagerHomeView: React.FC<ManagerHomeViewProps> = ({
  messages,
  isStreaming,
  activeRoutineName = null,
  promptDraft,
  onPromptDraftChange,
  selectedPromptServices,
  onTogglePromptServiceChip,
  highThinkingEnabled,
  onToggleHighThinking,
  attachments,
  onAddImageFiles,
  onRemoveAttachment,
  attachmentError,
  onDismissAttachmentError,
  statusNotice,
  onDismissNotice,
  onSendMessage,
  onStopStreaming,
  onRegenerateMessage,
  onSendStarter,
  promptFocusSignal = 0,
  onRequestConfirmation,
  onRecordActivity,
  renderActionCard,
  isVoiceOpen = false,
  isVoiceActive = false,
  miniVoiceBar,
  onStartOrToggleVoice,
  sessionTitle = 'New Session',
  sessionContext,
  onInspectService,
}) => {
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dragCounterRef = useRef<number>(0);

  const [isDragActive, setIsDragActive] = useState(false);
  const [isUserScrolledUp, setIsUserScrolledUp] = useState(false);

  const hasConversation = messages.length > 0;

  useEffect(() => {
    if (promptFocusSignal > 0) {
      window.requestAnimationFrame(() => {
        promptTextareaRef.current?.focus();
      });
    }
  }, [promptFocusSignal]);

  // Smoothly auto-scroll to newest content unless the user manually scrolled up
  useEffect(() => {
    if (!hasConversation || isUserScrolledUp) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: isStreaming ? 'auto' : 'smooth',
    });
  }, [messages, hasConversation, isStreaming, isUserScrolledUp]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    setIsUserScrolledUp(distanceFromBottom > 120);
  };

  const scrollToLatest = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    setIsUserScrolledUp(false);
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  };

  // Drag-and-drop image handlers on the entire Manager Home view
  const handleDragEnter = (event: React.DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dragCounterRef.current += 1;
    setIsDragActive(true);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDragActive(false);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragCounterRef.current = 0;
    setIsDragActive(false);
    const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      onAddImageFiles(files);
      promptTextareaRef.current?.focus();
    }
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="animate-view-enter relative flex h-full flex-col justify-between"
    >
      {/* Drag-and-Drop Overlay */}
      {isDragActive && (
        <div
          aria-live="assertive"
          className="pointer-events-none absolute inset-3 z-30 flex items-center justify-center rounded-[28px] border-2 border-dashed border-[var(--google-blue)] bg-[var(--surface-tonal)]/92"
        >
          <div className="flex flex-col items-center gap-2.5 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]">
              <ImagePlus className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="font-display text-base font-medium text-[var(--text-primary)]">
              Drop images to analyze with Google Services Manager
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Screenshots, schedules, receipts, or handwritten notes (PNG, JPEG, WebP, GIF)
            </p>
          </div>
        </div>
      )}

      {/* Scrollable Center Canvas + Non-Overlapping Scroll-to-Latest Button */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className={`workspace-scroll h-full overflow-y-auto px-4 sm:px-8 ${
            hasConversation ? 'pb-6 pt-5 sm:pt-7' : 'pb-6 pt-6 sm:pt-12'
          }`}
        >
          <div className="mx-auto flex max-w-[820px] flex-col">
            {hasConversation ? (
              <>
                {sessionContext && (
                  <SessionContextBar
                    sessionTitle={sessionTitle}
                    snapshot={sessionContext}
                    onInspectService={onInspectService}
                  />
                )}
                {activeRoutineName && isStreaming && (
                  <div
                    role="status"
                    data-active="true"
                    className="gemini-active-ring gemini-active-glow animate-popover-enter mb-4 flex items-center justify-between gap-3 rounded-2xl border border-transparent bg-[var(--surface-elevated)] px-4 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <GeminiSparkleIcon size={16} animated idSuffix="active-routine" className="shrink-0" />
                      <span className="truncate font-display text-xs font-medium text-[var(--text-primary)]">
                        Running routine: {activeRoutineName}
                      </span>
                    </div>
                    <span className="thinking-shimmer-text shrink-0 text-[11px] font-medium">
                      Coordinating services...
                    </span>
                  </div>
                )}
                <ChatThread
                  messages={messages}
                  isStreaming={isStreaming}
                  onRegenerate={onRegenerateMessage}
                  onRequestConfirmation={onRequestConfirmation}
                  onRecordActivity={onRecordActivity}
                  renderActionCard={renderActionCard}
                />
              </>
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

                {/* 4 Clean Google-Style Starter Suggestion Cards (Send Immediately on Click) */}
                <section aria-label="Suggested workspace starters" className="mt-7 sm:mt-12">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {STARTER_PROMPTS.map((starter, index) => (
                      <button
                        key={starter.id}
                        type="button"
                        disabled={isStreaming}
                        onClick={() => onSendStarter(starter)}
                        style={{ animationDelay: `${index * 45}ms` }}
                        className="animate-card-enter group flex flex-col justify-between rounded-[22px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-4 text-left transition-all duration-200 ease-[var(--ease-m3-emphasized)] hover:-translate-y-0.5 hover:bg-[var(--surface-elevated)] hover:shadow-[var(--shadow-card-hover)] active:scale-[0.985] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:p-4.5"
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

        {/* Floating Jump-to-Latest Button cleanly pinned above the prompt bar */}
        {hasConversation && isUserScrolledUp && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2">
            <button
              type="button"
              onClick={scrollToLatest}
              aria-label="Jump to latest message"
              className="animate-popover-enter pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-4 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] shadow-[var(--shadow-popover)] transition-all duration-150 hover:bg-[var(--surface-tonal)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
            >
              <ArrowDown className="h-3.5 w-3.5 text-[var(--google-blue)]" aria-hidden="true" />
              <span>Jump to latest</span>
            </button>
          </div>
        )}
      </div>

      {/* Floating Bottom Multimodal Prompt Bar (+ Docked Mini Voice Bar when minimized) */}
      <div className="shrink-0 bg-[var(--surface-canvas)] px-4 pb-3.5 pt-2 sm:px-8 sm:pb-5">
        {miniVoiceBar}
        <ManagerPromptBar
          value={promptDraft}
          onChange={onPromptDraftChange}
          selectedServices={selectedPromptServices}
          onToggleServiceChip={onTogglePromptServiceChip}
          highThinkingEnabled={highThinkingEnabled}
          onToggleHighThinking={onToggleHighThinking}
          attachments={attachments}
          onAddImageFiles={onAddImageFiles}
          onRemoveAttachment={onRemoveAttachment}
          attachmentError={attachmentError}
          onDismissAttachmentError={onDismissAttachmentError}
          isStreaming={isStreaming}
          onSend={onSendMessage}
          onStop={onStopStreaming}
          statusNotice={statusNotice}
          onDismissNotice={onDismissNotice}
          isVoiceOpen={isVoiceOpen}
          isVoiceActive={isVoiceActive}
          onStartOrToggleVoice={onStartOrToggleVoice}
          textareaRef={promptTextareaRef}
        />
      </div>
    </div>
  );
};
