import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { KEYBOARD_SHORTCUT_GROUPS } from '../../utils/commandPalette';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="keyboard-shortcuts-title"
        className="animate-modal-enter w-full max-w-[520px] overflow-hidden rounded-[28px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--surface-tonal)] text-[var(--google-blue)]">
              <Keyboard className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="keyboard-shortcuts-title"
                className="font-display text-lg font-medium text-[var(--text-primary)]"
              >
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Navigate Google Services Manager at keyboard speed
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="workspace-scroll max-h-[min(65dvh,480px)] space-y-5 overflow-y-auto px-6 py-5">
          {KEYBOARD_SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h3 className="mb-2.5 font-display text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {group.title}
              </h3>
              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-tonal)]/75">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text-primary)] sm:text-[13px]">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {item.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {item.keys.map((keyLabel, idx) => (
                        <React.Fragment key={keyLabel}>
                          {idx > 0 && (
                            <span className="text-[10px] text-[var(--text-muted)]">+</span>
                          )}
                          <kbd className="inline-flex min-w-[24px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-primary)] shadow-2xs">
                            {keyLabel}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-6 py-3.5">
          <p className="text-[11px] text-[var(--text-muted)]">
            Single-key shortcuts pause automatically while typing.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[var(--google-blue)] px-5 py-1.5 text-xs font-medium text-white transition-all hover:opacity-90 active:scale-[0.98] dark:text-[#041E49]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
