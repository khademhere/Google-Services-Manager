import React from 'react';
import { Check, PauseCircle, Plus } from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import type { PausedServiceNotice } from '../../types/chat';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface PausedServiceChipsProps {
  notices?: PausedServiceNotice[];
  onEnabledService?: (serviceId: PausedServiceNotice['serviceId'], serviceName: string) => void;
}

export const PausedServiceChips: React.FC<PausedServiceChipsProps> = ({
  notices = [],
  onEnabledService,
}) => {
  const { isServiceEnabled, toggleService } = useServices();

  if (notices.length === 0) return null;

  // Deduplicate by serviceId
  const unique = notices.filter(
    (item, idx, arr) => arr.findIndex((other) => other.serviceId === item.serviceId) === idx
  );

  return (
    <div
      aria-label="Paused Google services"
      className="mt-3.5 flex flex-col gap-2"
    >
      {unique.map((notice) => {
        const isNowEnabled = isServiceEnabled(notice.serviceId);

        const handleEnable = () => {
          if (isNowEnabled) return;
          const activated = toggleService(notice.serviceId);
          if (activated) {
            onEnabledService?.(notice.serviceId, notice.serviceName);
          }
        };

        return (
          <div
            key={notice.serviceId}
            className="animate-card-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FBBC04]/40 bg-[#FEF7E0]/70 px-3.5 py-2.5 dark:border-[#FBBC04]/30 dark:bg-[#FBBC04]/10"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-hairline)]">
                <GoogleServiceIcon serviceId={notice.serviceId} size={18} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <PauseCircle
                    className="h-3.5 w-3.5 shrink-0 text-[#B06000] dark:text-[#FDD663]"
                    aria-hidden="true"
                  />
                  <p className="truncate font-display text-xs font-semibold text-[var(--text-primary)]">
                    {notice.serviceName} is paused
                  </p>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {notice.reason}
                </p>
              </div>
            </div>

            {isNowEnabled ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EA] px-3 py-1.5 text-xs font-medium text-[#137333] dark:bg-[#34A853]/20 dark:text-[#81C995]">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{notice.serviceName} Enabled</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleEnable}
                aria-label={`Enable ${notice.serviceName}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--google-blue)] px-3.5 py-1.5 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-[var(--google-blue-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] focus-visible:ring-offset-1 dark:text-[#041E49]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Enable {notice.serviceName}</span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
