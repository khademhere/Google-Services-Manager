import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { getSafeExternalUrl } from '../../utils/chatStreamParser';

interface MarkdownContentProps {
  content: string;
  compact?: boolean;
}

const CodeBlock: React.FC<{ children?: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => {
  const [copied, setCopied] = useState(false);
  const rawCode = String(children ?? '').replace(/\n$/, '');
  const language = className?.replace(/^language-/, '') || '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3.5 py-1.5 text-[11px] text-[var(--text-muted)]">
        <span className="font-mono uppercase tracking-wider">{language || 'text'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Copy code snippet"
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[#34A853]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="workspace-scroll overflow-x-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-[var(--text-primary)]">
        <code>{rawCode}</code>
      </pre>
    </div>
  );
};

export const MarkdownContent: React.FC<MarkdownContentProps> = ({
  content,
  compact = false,
}) => {
  return (
    <div
      className={`manager-markdown max-w-none break-words text-[var(--text-primary)] ${
        compact ? 'text-[13px] leading-relaxed' : 'text-[15px] leading-[1.68]'
      }`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="font-display mb-2.5 mt-4 text-lg font-semibold tracking-tight text-[var(--text-primary)] first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="font-display mb-2 mt-4 text-[16px] font-semibold tracking-tight text-[var(--text-primary)] first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="font-display mb-1.5 mt-3.5 text-[14.5px] font-semibold text-[var(--text-primary)] first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="mb-3 last:mb-0 text-[var(--text-primary)]">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="mb-3 list-disc space-y-1.5 pl-5 last:mb-0 marker:text-[var(--text-muted)]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 list-decimal space-y-1.5 pl-5 last:mb-0 marker:font-medium marker:text-[var(--text-secondary)]">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[var(--text-primary)]">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-[var(--text-secondary)]">{children}</em>
          ),
          hr: () => <hr className="my-4 border-[var(--border-hairline)]" />,
          blockquote: ({ children }) => (
            <blockquote className="my-3 rounded-r-xl border-l-[3px] border-[var(--google-blue)] bg-[var(--surface-tonal)] py-2 pl-3.5 pr-3 text-[var(--text-secondary)]">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="workspace-scroll my-3.5 overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
              <table className="w-full min-w-[420px] border-collapse text-left text-[13px]">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--surface-tonal)]">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 font-display text-xs font-semibold text-[var(--text-secondary)]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-t border-[var(--border-hairline)] px-3.5 py-2.5 align-top text-[var(--text-primary)]">
              {children}
            </td>
          ),
          a: ({ href, children }) => {
            const safeUrl = getSafeExternalUrl(href);
            if (!safeUrl) {
              return <span className="font-medium text-[var(--text-primary)]">{children}</span>;
            }
            return (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-[var(--google-blue-strong)] underline decoration-[var(--google-blue)]/40 underline-offset-2 transition-colors hover:decoration-[var(--google-blue)] dark:text-[var(--google-blue)]"
              >
                <span>{children}</span>
                <ExternalLink className="inline h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            );
          },
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }) => {
            const isBlock = Boolean(className) || String(children ?? '').includes('\n');
            if (isBlock) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            }
            return (
              <code className="rounded-md bg-[var(--surface-tonal)] px-1.5 py-0.5 font-mono text-[0.86em] text-[var(--text-primary)]">
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
