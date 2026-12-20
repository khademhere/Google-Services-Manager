import React, { useEffect, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import { GoogleServiceId } from '../../types/workspace';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface AppsLauncherPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  onInspectService: (serviceId: GoogleServiceId) => void;
  onManageAllServices: () => void;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
}

export const AppsLauncherPopover: React.FC<AppsLauncherPopoverProps> = ({
  isOpen,
  onClose,
  onInspectService,
  onManageAllServices,
  anchorRef,
}) => {
  const { services, activeCount, getServiceStatus } = useServices();
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        anchorRef.current?.focus();
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        anchorRef.current &&
        !anchorRef.current.contains(target)
      ) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen) return null;

  return (
    <>
      {/* Mobile Backdrop Scrim */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-40 bg-black/38 sm:hidden"
      />

      <div
        ref={popoverRef}
        role="dialog"
        aria-label="Google Apps Launcher"
        className="animate-sheet-up sm:animate-popover-enter fixed inset-x-0 bottom-0 z-50 w-full max-h-[84dvh] rounded-t-[28px] border-t border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-3 pb-5 shadow-[var(--shadow-popover)] sm:absolute sm:inset-auto sm:right-2 sm:top-[58px] sm:w-[336px] sm:max-w-[calc(100vw-1rem)] sm:max-h-none sm:rounded-[28px] sm:border sm:pb-3"
      >
        {/* Mobile Bottom-Sheet Drag Handle Cue */}
        <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" aria-hidden="true" />

        <div className="rounded-[22px] bg-[var(--surface-elevated)] p-2.5">
          <div className="mb-2 flex items-center justify-between px-2 pt-1">
            <span className="font-display text-xs font-medium text-[var(--text-secondary)]">
              Google Services
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {activeCount} of {services.length} active
            </span>
          </div>

          <div className="workspace-scroll grid max-h-[min(56dvh,460px)] grid-cols-3 gap-1 overflow-y-auto pb-1 pr-0.5 sm:max-h-[min(480px,calc(100vh-160px))]">
            {services.map((service) => {
              const status = getServiceStatus(service.id);
              const isPaused = status === 'paused';
              const dotColor =
                status === 'connected'
                  ? 'bg-[#34A853]'
                  : status === 'ready'
                  ? 'bg-[#4285F4]'
                  : 'bg-[var(--border-strong)]';

              return (
                <button
                  key={service.id}
                  type="button"
                  aria-label={`${service.name}, ${status}`}
                  onClick={() => onInspectService(service.id)}
                  className={`group relative flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-center transition-all duration-150 hover:bg-[var(--surface-tonal)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                    isPaused ? 'opacity-60' : ''
                  }`}
                >
                  <span
                    className={`relative flex h-11 w-11 items-center justify-center rounded-2xl transition-transform duration-150 group-hover:scale-105 ${service.tintBg}`}
                  >
                    <GoogleServiceIcon serviceId={service.id} size={25} />
                    <span
                      aria-hidden="true"
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface-elevated)] ${dotColor}`}
                    />
                  </span>
                  <span className="w-full truncate text-xs font-medium text-[var(--text-primary)]">
                    {service.shortName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-2.5 flex justify-center">
          <button
            type="button"
            onClick={onManageAllServices}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-5 text-xs font-medium text-[var(--google-blue-strong)] transition-all duration-150 hover:bg-[var(--surface-hover)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] dark:text-[var(--google-blue)] sm:h-9"
          >
            <span>Manage connected services</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
};
