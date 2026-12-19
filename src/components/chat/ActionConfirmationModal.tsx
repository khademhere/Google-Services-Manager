import React, { useEffect } from 'react';
import { Loader2, ShieldCheck, X } from 'lucide-react';
import type { GoogleServiceId } from '../../types/workspace';
import { GoogleServiceIcon } from '../icons/GoogleServiceIcons';

export interface PendingConfirmationRequest {
  serviceId: GoogleServiceId;
  title: string;
  description: string;
  details: Array<{ label: string; value: string }>;
  confirmLabel: string;
  requiresSignIn: boolean;
  onConfirm: () => Promise<void> | void;
  onSignInAndRun?: () => Promise<void> | void;
}

interface ActionConfirmationModalProps {
  request: PendingConfirmationRequest | null;
  isSubmitting: boolean;
  onClose: () => void;
}

export const ActionConfirmationModal: React.FC<ActionConfirmationModalProps> = ({
  request,
  isSubmitting,
  onClose,
}) => {
  useEffect(() => {
    if (!request) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [request, isSubmitting, onClose]);

  if (!request) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/32 p-4"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-popover-enter w-full max-w-[440px] rounded-[28px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 shadow-[var(--shadow-popover)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]">
              <GoogleServiceIcon serviceId={request.serviceId} size={22} />
            </span>
            <div>
              <h2
                id="action-confirm-title"
                className="font-display text-base font-semibold text-[var(--text-primary)]"
              >
                {request.title}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Confirm before updating your Google Workspace
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
          {request.description}
        </p>

        {request.details.length > 0 && (
          <div className="mt-3.5 space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-3.5">
            {request.details.map((row) => (
              <div key={row.label} className="flex items-start justify-between gap-3 text-xs">
                <span className="shrink-0 font-medium text-[var(--text-muted)]">
                  {row.label}
                </span>
                <span className="min-w-0 text-right font-medium text-[var(--text-primary)] break-words">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        )}

        {request.requiresSignIn && (
          <div className="mt-3.5 flex items-start gap-2 rounded-2xl border border-[var(--google-blue)]/25 bg-[var(--surface-active-pill)]/50 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--google-blue)]"
              aria-hidden="true"
            />
            <span>
              Sign in with Google Workspace first so this action runs directly on your account.
            </span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-full px-4 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tonal)] disabled:opacity-50"
          >
            Cancel
          </button>

          {request.requiresSignIn && request.onSignInAndRun ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void request.onSignInAndRun?.()}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--google-blue)] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--google-blue-strong)] disabled:opacity-60 dark:text-[#041E49]"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>Sign in with Google &amp; Run</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void request.onConfirm()}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--google-blue)] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--google-blue-strong)] disabled:opacity-60 dark:text-[#041E49]"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{request.confirmLabel}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
