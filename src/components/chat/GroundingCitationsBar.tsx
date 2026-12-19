import React from 'react';
import { ExternalLink, Globe, MapPin } from 'lucide-react';
import type { GroundingCitation } from '../../types/chat';
import { getSafeExternalUrl } from '../../utils/chatStreamParser';

interface GroundingCitationsBarProps {
  citations?: GroundingCitation[];
}

export const GroundingCitationsBar: React.FC<GroundingCitationsBarProps> = ({
  citations = [],
}) => {
  const safeCitations = citations
    .map((c) => ({ ...c, safeUrl: getSafeExternalUrl(c.url) }))
    .filter((c): c is GroundingCitation & { safeUrl: string } => Boolean(c.safeUrl));

  if (safeCitations.length === 0) return null;

  return (
    <div
      aria-label="Grounded Google Search and Maps sources"
      className="mt-3.5 flex flex-wrap items-center gap-1.5"
    >
      <span className="mr-1 text-[11px] font-medium text-[var(--text-muted)]">
        Sources
      </span>
      {safeCitations.slice(0, 8).map((cit) => {
        let host = '';
        try {
          host = new URL(cit.safeUrl).hostname.replace(/^www\./, '');
        } catch {
          host = '';
        }

        return (
          <a
            key={cit.id}
            href={cit.safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={cit.snippet || cit.title}
            className="inline-flex max-w-[230px] items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--google-blue)]/40 hover:bg-[var(--surface-elevated)] hover:text-[var(--google-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
          >
            {cit.sourceType === 'maps' ? (
              <MapPin className="h-3 w-3 shrink-0 text-[#EA4335]" aria-hidden="true" />
            ) : (
              <Globe className="h-3 w-3 shrink-0 text-[var(--google-blue)]" aria-hidden="true" />
            )}
            <span className="truncate">{cit.title || host}</span>
            <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
          </a>
        );
      })}
    </div>
  );
};
