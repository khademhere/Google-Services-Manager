import React, { useState } from 'react';
import { ChevronDown, Sparkles } from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';

interface ThinkingProcessCardProps {
  thoughtSummary?: string;
  isThinking?: boolean;
}

/**
 * Gemini-authentic collapsible "Thinking process" Material 3 card.
 * - Shows a subtle shimmer wave while actively reasoning.
 * - Expands/collapses cleanly with one click when a thought summary is available.
 * - Automatically hides itself if the model skipped reasoning on a simple or Fast reply.
 */
export const ThinkingProcessCard: React.FC<ThinkingProcessCardProps> = ({
  thoughtSummary = '',
  isThinking = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const trimmedSummary = thoughtSummary.trim();
  const hasSummary = trimmedSummary.length > 0;

  // Hide cleanly if not thinking and no thought summary was returned
  if (!isThinking && !hasSummary) {
    return null;
  }

  return (
    <div className="mb-3 max-w-full">
      <div
        data-active={isThinking}
        className={`gemini-active-ring gemini-active-glow rounded-[20px] border transition-all duration-200 ${
          isThinking
            ? 'border-transparent bg-[var(--surface-tonal)]'
            : 'border-[var(--border-hairline)] bg-[var(--surface-tonal)]/75'
        }`}
      >
        <div className="overflow-hidden rounded-[inherit]">
        <button
          type="button"
          onClick={() => {
            if (hasSummary) {
              setIsExpanded((prev) => !prev);
            }
          }}
          disabled={!hasSummary}
          aria-expanded={hasSummary ? isExpanded : undefined}
          className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
            hasSummary
              ? 'cursor-pointer hover:bg-[var(--surface-hover)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--google-blue)]'
              : 'cursor-default'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                isThinking
                  ? 'bg-gradient-to-tr from-[#4285F4]/20 via-[#9B72CB]/25 to-[#D96570]/20 text-[var(--google-blue)]'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              <Sparkles
                className={`h-3 w-3 ${isThinking ? 'animate-thinking-pulse' : ''}`}
                aria-hidden="true"
              />
            </span>
            {isThinking ? (
              <span className="thinking-shimmer-text font-display text-xs font-medium tracking-tight">
                Thinking...
              </span>
            ) : (
              <span className="font-display text-xs font-medium text-[var(--text-secondary)]">
                Thinking process
              </span>
            )}
          </span>

          {hasSummary && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
              <span>{isExpanded ? 'Hide' : 'Show'}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ease-[var(--ease-m3-emphasized)] ${
                  isExpanded ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </span>
          )}
        </button>

        {/* Subtle animated shimmer wave bar while reasoning */}
        {isThinking && (
          <div className="h-[2px] w-full overflow-hidden bg-transparent">
            <div className="thinking-wave-bar h-full w-full" />
          </div>
        )}

        {/* Collapsible Thought Summary Body */}
        {hasSummary && isExpanded && (
          <div className="animate-view-enter border-t border-[var(--border-hairline)] px-4 py-3 text-[var(--text-secondary)]">
            <div className="border-l-2 border-[var(--gemini-mid)]/45 pl-3 text-[var(--text-secondary)]">
              <MarkdownContent content={trimmedSummary} compact />
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
