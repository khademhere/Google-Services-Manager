import React, { useEffect } from 'react';
import { Moon, Sun, X, PanelLeftClose, Sparkles, Keyboard } from 'lucide-react';
import { ThemeMode } from '../../types/workspace';

interface SettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  isRailCollapsed: boolean;
  onToggleRail: () => void;
  highThinkingEnabled: boolean;
  onToggleHighThinking: () => void;
  onOpenShortcuts?: () => void;
}

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  isOpen,
  onClose,
  theme,
  onSetTheme,
  isRailCollapsed,
  onToggleRail,
  highThinkingEnabled,
  onToggleHighThinking,
  onOpenShortcuts,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-settings-title"
        className="animate-modal-enter w-full max-w-[500px] rounded-[28px] border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 shadow-[var(--shadow-popover)]"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2
              id="workspace-settings-title"
              className="font-display text-xl font-medium text-[var(--text-primary)]"
            >
              Workspace Settings
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Personalize your Material Design 3 workspace shell preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Theme selector */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">Theme</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Choose Light Workspace or Gemini Dark surfaces.
              </p>
            </div>
            <div className="inline-flex items-center rounded-full bg-[var(--surface-tonal)] p-1">
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  theme === 'light'
                    ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  theme === 'dark'
                    ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          {/* Compact navigation rail */}
          <div className="flex items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-4">
            <div className="flex items-start gap-3">
              <PanelLeftClose
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Compact Navigation Rail
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Collapse the left navigation rail to icon-only mode on desktop.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isRailCollapsed}
              aria-label="Toggle compact navigation rail"
              onClick={onToggleRail}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                isRailCollapsed
                  ? 'bg-[var(--google-blue)]'
                  : 'bg-[var(--border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                  isRailCollapsed ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* High Thinking Default */}
          <div className="flex items-center justify-between gap-4 border-t border-[var(--border-hairline)] pt-4">
            <div className="flex items-start gap-3">
              <Sparkles
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  High Thinking Default
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Pre-select deep multi-service reasoning in the Manager prompt bar.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={highThinkingEnabled}
              aria-label="Toggle High Thinking default"
              onClick={onToggleHighThinking}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
                highThinkingEnabled
                  ? 'bg-[var(--google-blue)]'
                  : 'bg-[var(--border-strong)]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                  highThinkingEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Keyboard Shortcuts Reference */}
          <div className="rounded-2xl bg-[var(--surface-tonal)] p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                <Keyboard className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
                <span>Keyboard Shortcuts</span>
              </div>
              {onOpenShortcuts && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShortcuts();
                  }}
                  className="rounded-full bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--google-blue-strong)] transition-colors hover:bg-[var(--surface-hover)] dark:text-[var(--google-blue)]"
                >
                  View all (?)
                </button>
              )}
            </div>
            <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center justify-between">
                <span>Open Command Palette</span>
                <kbd className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                  Ctrl + K
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>Focus Manager prompt bar</span>
                <kbd className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                  /
                </kbd>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[var(--google-blue)] px-5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] dark:text-[#041E49]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
