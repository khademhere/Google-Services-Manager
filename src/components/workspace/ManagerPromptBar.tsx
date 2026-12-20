import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Brain,
  Check,
  ImagePlus,
  Plus,
  Square,
  X,
  Zap,
} from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import { GROUNDING_SOURCES } from '../../data/googleServices';
import type { ChatImageAttachment } from '../../types/chat';
import type { GoogleServiceId } from '../../types/workspace';
import { CLIENT_MAX_IMAGES, formatFileSize } from '../../utils/chatStreamParser';
import { GeminiSparkleIcon, GoogleGIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface ManagerPromptBarProps {
  value: string;
  onChange: (value: string) => void;
  selectedServices: GoogleServiceId[];
  onToggleServiceChip: (serviceId: GoogleServiceId) => void;
  highThinkingEnabled: boolean;
  onToggleHighThinking: () => void;
  attachments: ChatImageAttachment[];
  onAddImageFiles: (files: File[]) => void;
  onRemoveAttachment: (attachmentId: string) => void;
  attachmentError: string | null;
  onDismissAttachmentError: () => void;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
  statusNotice: string | null;
  onDismissNotice: () => void;
  isVoiceOpen?: boolean;
  isVoiceActive?: boolean;
  onStartOrToggleVoice?: () => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export const ManagerPromptBar: React.FC<ManagerPromptBarProps> = ({
  value,
  onChange,
  selectedServices,
  onToggleServiceChip,
  highThinkingEnabled,
  onToggleHighThinking,
  attachments,
  onAddImageFiles,
  onRemoveAttachment,
  attachmentError,
  onDismissAttachmentError,
  isStreaming,
  onSend,
  onStop,
  statusNotice,
  onDismissNotice,
  isVoiceOpen = false,
  isVoiceActive = false,
  onStartOrToggleVoice,
  textareaRef,
}) => {
  const { services, enabledServiceIds } = useServices();
  const [isFocused, setIsFocused] = useState(false);
  const [isServicePickerOpen, setIsServicePickerOpen] = useState(false);

  const pickerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeTextareaRef = textareaRef ?? localTextareaRef;

  // Auto-expand multi-line textarea smoothly up to 168px
  useLayoutEffect(() => {
    const el = activeTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 44), 168);
    el.style.height = `${nextHeight}px`;
  }, [value, activeTextareaRef]);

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

  const activeServices = services.filter((svc) => enabledServiceIds.includes(svc.id));
  const pausedServices = services.filter((svc) => !enabledServiceIds.includes(svc.id));

  // Only render focus chips that are currently active (non-paused)
  const pinnedServiceObjects = activeServices.filter((svc) =>
    selectedServices.includes(svc.id)
  );

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          imageFiles.push(file);
        }
      }
    }
    if (imageFiles.length > 0) {
      event.preventDefault();
      onAddImageFiles(imageFiles);
    }
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    if (files.length > 0) {
      onAddImageFiles(files);
    }
    // Reset so selecting the same file again still triggers onChange
    event.target.value = '';
  };

  return (
    <div className="mx-auto w-full max-w-[820px]">
      {/* Service Handoff or Status Notice */}
      {statusNotice && (
        <div
          role="status"
          className="animate-view-enter mb-2.5 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-4 py-2 text-xs text-[var(--text-secondary)]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <GeminiSparkleIcon size={15} idSuffix="prompt-notice" className="shrink-0" />
            <span className="truncate sm:whitespace-normal">{statusNotice}</span>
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

      {/* Image Validation Error Banner */}
      {attachmentError && (
        <div
          role="alert"
          className="animate-view-enter mb-2.5 flex items-center justify-between gap-3 rounded-2xl border border-[#EA4335]/30 bg-[#FCE8E6]/70 px-4 py-2 text-xs text-[#A50E0E] dark:bg-[#EA4335]/15 dark:text-[#F2B8B5]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{attachmentError}</span>
          </div>
          <button
            type="button"
            onClick={onDismissAttachmentError}
            aria-label="Dismiss attachment error"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-black/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Floating Pill Multimodal Prompt Container */}
      <div
        data-focused={isFocused}
        className="gemini-focus-ring gemini-focus-glow rounded-[28px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-3 shadow-[var(--shadow-prompt)] transition-all duration-200 focus-within:bg-[var(--surface-elevated)] sm:p-3.5"
      >
        {/* Attached Image Thumbnail Tray */}
        {attachments.length > 0 && (
          <div
            aria-label="Attached images"
            className="workspace-scroll mb-2.5 flex items-center gap-2 overflow-x-auto px-1.5 pt-0.5 sm:flex-wrap sm:overflow-visible"
          >
            {attachments.map((img) => (
              <div
                key={img.id}
                className="group relative flex shrink-0 items-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-1.5 pr-7 shadow-2xs"
              >
                <img
                  src={img.previewUrl}
                  alt={img.name}
                  className="h-11 w-11 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 max-w-[130px]">
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {img.name}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">
                    {formatFileSize(img.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(img.id)}
                  aria-label={`Remove attached image ${img.name}`}
                  title="Remove image"
                  className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--surface-tonal)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Auto-expanding Textarea */}
        <div className="px-2 pt-0.5">
          <label htmlFor="manager-prompt-input" className="sr-only">
            Ask Google Services Manager
          </label>
          <textarea
            id="manager-prompt-input"
            ref={activeTextareaRef}
            rows={1}
            value={value}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              attachments.length > 0
                ? 'Ask Manager what to analyze or extract from these images...'
                : 'Ask Google Services Manager to coordinate across Gmail, Calendar, Drive, Maps, or paste an image...'
            }
            className="workspace-scroll min-h-[44px] max-h-[168px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>

        {/* Hidden Image File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          onChange={handleFileInputChange}
          aria-label="Upload images for analysis"
          className="hidden"
        />

        {/* Bottom Controls Row */}
        <div className="mt-1.5 flex items-center justify-between gap-2 pt-1 sm:mt-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {/* High Thinking / Fast Mode Toggle Pill */}
            <button
              type="button"
              onClick={onToggleHighThinking}
              aria-pressed={highThinkingEnabled}
              aria-label={
                highThinkingEnabled
                  ? 'High Thinking mode active. Switch to Fast mode'
                  : 'Fast mode active. Switch to High Thinking mode'
              }
              title={
                highThinkingEnabled
                  ? 'High Thinking ON — deeper planning with reasoning trace. Click for Fast mode.'
                  : 'Fast mode ON — quicker replies. Click for High Thinking.'
              }
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:px-3 ${
                highThinkingEnabled
                  ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                  : 'border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {highThinkingEnabled ? (
                <>
                  <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">High Thinking</span>
                  <span className="sm:hidden">Thinking</span>
                </>
              ) : (
                <>
                  <Zap className="h-3.5 w-3.5 shrink-0 text-[#FBBC04]" aria-hidden="true" />
                  <span>Fast</span>
                </>
              )}
            </button>

            {/* Removable @Service Focus Chips */}
            {pinnedServiceObjects.slice(0, 4).map((service) => (
              <button
                key={service.id}
                type="button"
                onClick={() => onToggleServiceChip(service.id)}
                title={`Remove @${service.shortName} focus tag`}
                aria-label={`Remove ${service.name} chip`}
                className="group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] pl-2 pr-2.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
              >
                <GoogleServiceIcon serviceId={service.id} size={15} />
                <span>@{service.shortName}</span>
                <X
                  className="h-3 w-3 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-primary)]"
                  aria-hidden="true"
                />
              </button>
            ))}

            {pinnedServiceObjects.length > 4 && (
              <span className="shrink-0 px-1.5 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                +{pinnedServiceObjects.length - 4}
              </span>
            )}

            {/* + Service Focus Picker */}
            <div ref={pickerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsServicePickerOpen((prev) => !prev)}
                aria-expanded={isServicePickerOpen}
                aria-label="Add or remove Google service focus tags"
                className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-[var(--border-strong)] px-2.5 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Service</span>
              </button>

              {isServicePickerOpen && (
                <div
                  role="dialog"
                  aria-label="Tag active Google services for this message"
                  className="animate-sheet-up sm:animate-popover-enter fixed inset-x-3 bottom-24 z-50 mx-auto max-w-[340px] rounded-[24px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-2 shadow-[var(--shadow-popover)] sm:absolute sm:inset-auto sm:bottom-10 sm:left-0 sm:mx-0 sm:w-[272px] sm:rounded-[22px]"
                >
                  <div className="flex items-center justify-between px-2.5 py-1.5">
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      Tag @Service for this turn
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {activeServices.length}/{services.length} active
                    </span>
                  </div>

                  <div className="workspace-scroll max-h-60 space-y-0.5 overflow-y-auto">
                    {activeServices.map((svc) => {
                      const isTagged = selectedServices.includes(svc.id);
                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => onToggleServiceChip(svc.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                            isTagged
                              ? 'bg-[var(--surface-tonal)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <GoogleServiceIcon serviceId={svc.id} size={16} />
                            <span>@{svc.shortName}</span>
                          </span>
                          {isTagged && (
                            <Check
                              className="h-3.5 w-3.5 text-[var(--google-blue)]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}

                    {pausedServices.length > 0 && (
                      <div className="mt-1.5 border-t border-[var(--border-hairline)] pt-1.5">
                        <p className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                          Paused in Connected Services
                        </p>
                        {pausedServices.map((svc) => (
                          <div
                            key={svc.id}
                            className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs text-[var(--text-muted)] opacity-65"
                          >
                            <span className="flex items-center gap-2.5">
                              <GoogleServiceIcon serviceId={svc.id} size={15} />
                              <span>{svc.shortName}</span>
                            </span>
                            <span className="text-[10px]">Paused</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Action Controls: Attach Image, Live Voice, Send/Stop */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={attachments.length >= CLIENT_MAX_IMAGES || isStreaming}
              title={
                attachments.length >= CLIENT_MAX_IMAGES
                  ? `Maximum ${CLIENT_MAX_IMAGES} images attached`
                  : 'Attach image for analysis (or drag & drop / Ctrl+V)'
              }
              aria-label="Attach image"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] transition-all duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:h-9 sm:w-9"
            >
              <ImagePlus className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            {/* Live Gemini Voice Entry Point: Talk to Manager */}
            <button
              type="button"
              onClick={onStartOrToggleVoice}
              aria-label={isVoiceOpen ? 'Open active voice session' : 'Talk to Manager'}
              aria-pressed={isVoiceOpen}
              title={
                isVoiceActive
                  ? 'Live Voice active — click to expand or minimize'
                  : 'Talk to Manager (Gemini Live Voice)'
              }
              className={`group inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:h-9 sm:px-3.5 ${
                isVoiceOpen
                  ? 'border-[#4285F4]/40 bg-gradient-to-r from-[#4285F4]/15 via-[#9B72CB]/15 to-[#D96570]/15 text-[var(--text-primary)] shadow-2xs'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:border-[#9B72CB]/45 hover:bg-[var(--surface-hover)]'
              }`}
            >
              <span className="relative flex items-center justify-center">
                <AudioLines
                  className={`h-4 w-4 shrink-0 ${
                    isVoiceOpen ? 'text-[#4285F4] dark:text-[#8AB4F8]' : 'text-[var(--gemini-mid)]'
                  }`}
                  aria-hidden="true"
                />
                {isVoiceActive && (
                  <span
                    aria-hidden="true"
                    className="animate-soft-pulse absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#34A853]"
                  />
                )}
              </span>
              <span className="hidden sm:inline">
                {isVoiceOpen ? 'Live' : 'Talk to Manager'}
              </span>
            </button>

            {/* Send / Stop Morphing Button */}
            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating"
                title="Stop generating"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--surface-canvas)] transition-transform duration-150 hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:h-9 sm:w-9"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSend}
                disabled={!canSend}
                aria-label="Send message"
                title="Send message (Enter)"
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] sm:h-9 sm:w-9 ${
                  canSend
                    ? 'bg-[var(--google-blue)] text-white hover:opacity-90 active:scale-95 dark:text-[#041E49]'
                    : 'cursor-not-allowed bg-[var(--surface-hover)] text-[var(--text-muted)] opacity-70'
                }`}
              >
                <ArrowUp className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Subtle Grounding Readiness Footer Row */}
      <div className="mt-2 hidden flex-wrap items-center justify-between gap-2 px-2 text-[11px] text-[var(--text-muted)] sm:flex">
        <span>
          Enter to send &middot; Shift+Enter for new line &middot; Drop or paste images to analyze
        </span>
        <div className="flex items-center gap-2">
          {GROUNDING_SOURCES.map((source) => (
            <span
              key={source.id}
              title={source.description}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-tonal)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]"
            >
              {source.id === 'search_data' ? (
                <GoogleGIcon size={11} />
              ) : (
                <GoogleServiceIcon serviceId="maps" size={11} />
              )}
              <span>{source.label}</span>
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[#34A853]"
              />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
