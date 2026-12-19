import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  RefreshCw,
  StopCircle,
} from 'lucide-react';
import { GOOGLE_SERVICES } from '../../data/googleServices';
import type { ChatMessage, ManagerActionCard } from '../../types/chat';
import { GeminiSparkleIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';
import { MarkdownContent } from './MarkdownContent';
import { ThinkingProcessCard } from './ThinkingProcessCard';

interface ChatMessageItemProps {
  message: ChatMessage;
  isLatestAssistant?: boolean;
  isAnyStreaming?: boolean;
  onRegenerate?: (messageId: string) => void;
  /** Extensible renderer for Prompt 4 interactive Google service cards */
  renderActionCard?: (card: ManagerActionCard) => React.ReactNode;
}

export const ChatMessageItem: React.FC<ChatMessageItemProps> = ({
  message,
  isLatestAssistant = false,
  isAnyStreaming = false,
  onRegenerate,
  renderActionCard,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyReply = async () => {
    if (!message.content.trim()) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (message.role === 'user') {
    const taggedServices = (message.focusedServices ?? [])
      .map((id) => GOOGLE_SERVICES.find((s) => s.id === id))
      .filter(Boolean);

    return (
      <article
        aria-label="Your message"
        className="animate-view-enter flex flex-col items-end gap-2"
      >
        {/* Attached Image Thumbnails */}
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-2 sm:max-w-[72%]">
            {message.attachments.map((img) => (
              <div
                key={img.id}
                className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] shadow-2xs"
              >
                <img
                  src={img.previewUrl}
                  alt={img.name}
                  className="h-28 w-auto max-w-[200px] object-cover sm:h-32"
                />
              </div>
            ))}
          </div>
        )}

        {/* User Message Material 3 Tonal Pill */}
        <div className="max-w-[88%] rounded-[24px] rounded-tr-[6px] bg-[var(--surface-tonal)] px-4 py-3 text-[15px] leading-relaxed text-[var(--text-primary)] sm:max-w-[78%] sm:px-5">
          {taggedServices.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {taggedServices.map((svc) =>
                svc ? (
                  <span
                    key={svc.id}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    <GoogleServiceIcon serviceId={svc.id} size={12} />
                    <span>@{svc.shortName}</span>
                  </span>
                ) : null
              )}
            </div>
          )}

          {message.content ? (
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          ) : (
            <p className="text-sm italic text-[var(--text-secondary)]">
              Attached {message.attachments?.length ?? 1} image
              {(message.attachments?.length ?? 1) > 1 ? 's' : ''} for analysis
            </p>
          )}
        </div>
      </article>
    );
  }

  // Manager (Assistant) Reply — Gemini borderless layout
  const showTypingSkeleton =
    Boolean(message.isStreaming) &&
    !message.isThinking &&
    !message.content &&
    !message.error;

  const hasActionCards = Boolean(message.actionCards && message.actionCards.length > 0);

  return (
    <article
      aria-label="Google Services Manager reply"
      className="group animate-view-enter flex items-start gap-3 sm:gap-4"
    >
      {/* Animated Gemini Sparkle Avatar */}
      <div
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] ${
          message.isStreaming ? 'shadow-[0_0_0_3px_rgba(66,133,244,0.12)]' : ''
        }`}
      >
        <GeminiSparkleIcon
          size={19}
          idSuffix={`msg-${message.id}`}
          className={message.isStreaming ? 'animate-gemini-orbit' : ''}
        />
      </div>

      {/* Main Reply Column */}
      <div className="min-w-0 flex-1 pt-0.5">
        {/* Collapsible Thinking Process Card */}
        <ThinkingProcessCard
          thoughtSummary={message.thoughtSummary}
          isThinking={message.isThinking}
        />

        {/* Waiting shimmer before first text token arrives (Fast mode) */}
        {showTypingSkeleton && (
          <div className="space-y-2.5 py-1.5" aria-label="Generating response">
            <div className="skeleton-shimmer h-3.5 w-3/4 rounded-full" />
            <div className="skeleton-shimmer h-3.5 w-1/2 rounded-full" />
          </div>
        )}

        {/* Rich Markdown Streamed Response */}
        {message.content && <MarkdownContent content={message.content} />}

        {/* Stopped Notice */}
        {message.wasStopped && !message.isStreaming && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <StopCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Response stopped</span>
          </p>
        )}

        {/* Inline Error State (Never masks API errors) */}
        {message.error && (
          <div
            role="alert"
            className="mt-2 flex flex-col gap-2.5 rounded-2xl border border-[#EA4335]/30 bg-[#FCE8E6]/65 px-4 py-3 text-xs text-[#A50E0E] dark:bg-[#EA4335]/15 dark:text-[#F2B8B5]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">{message.error.message}</p>
            </div>
            {onRegenerate && !isAnyStreaming && (
              <div>
                <button
                  type="button"
                  onClick={() => onRegenerate(message.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-current/25 bg-white/70 px-3 py-1 text-xs font-medium transition-colors hover:bg-white dark:bg-black/20 dark:hover:bg-black/35"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Try again</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Extensible Action Cards Slot (Ready for Prompt 4 Interactive Google Service Cards) */}
        {hasActionCards && (
          <div
            data-slot="manager-action-cards"
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {message.actionCards!.map((card) =>
              renderActionCard ? (
                <React.Fragment key={card.id}>{renderActionCard(card)}</React.Fragment>
              ) : (
                <div
                  key={card.id}
                  className="flex items-start gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-3.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-elevated)]">
                    <GoogleServiceIcon serviceId={card.serviceId} size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xs font-semibold text-[var(--text-primary)]">
                      {card.title}
                    </p>
                    {card.subtitle && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {card.subtitle}
                      </p>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {/* Subtle Hover / Focus Message Actions (Copy & Regenerate) */}
        {!message.isStreaming && (message.content || message.error) && (
          <div
            className={`mt-2.5 flex items-center gap-1 transition-opacity duration-150 ${
              isLatestAssistant
                ? 'opacity-100'
                : 'opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100'
            }`}
          >
            {message.content && (
              <button
                type="button"
                onClick={() => void handleCopyReply()}
                aria-label="Copy response"
                title="Copy response"
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#34A853]" aria-hidden="true" />
                    <span className="text-[#188038] dark:text-[#81C995]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}

            {isLatestAssistant && onRegenerate && !isAnyStreaming && (
              <button
                type="button"
                onClick={() => onRegenerate(message.id)}
                aria-label="Regenerate response"
                title="Regenerate response"
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Regenerate</span>
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
