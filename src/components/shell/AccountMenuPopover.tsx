import React, { useEffect, useRef } from 'react';
import { Layers, LogOut, Moon, Settings, Sun } from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import { ThemeMode } from '../../types/workspace';
import { GoogleSignInButton } from '../common/GoogleSignInButton';

interface AccountMenuPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenServices: () => void;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
}

export const AccountMenuPopover: React.FC<AccountMenuPopoverProps> = ({
  isOpen,
  onClose,
  theme,
  onToggleTheme,
  onOpenSettings,
  onOpenServices,
  anchorRef,
}) => {
  const {
    user,
    isWorkspaceConnected,
    isSigningIn,
    signInWithGoogle,
    signOutWorkspace,
    activeCount,
    totalCount,
  } = useServices();

  const menuRef = useRef<HTMLDivElement | null>(null);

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
        menuRef.current &&
        !menuRef.current.contains(target) &&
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

  const avatarInitial = (user?.displayName || user?.email || 'G')[0].toUpperCase();

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Workspace Account Menu"
      className="animate-popover-enter absolute right-2 top-[58px] z-50 w-[316px] max-w-[calc(100vw-1rem)] rounded-[28px] border border-[var(--border-hairline)] bg-[var(--surface-tonal)] p-3.5 shadow-[var(--shadow-popover)]"
    >
      <div className="flex flex-col items-center rounded-[22px] bg-[var(--surface-elevated)] px-5 py-5 text-center">
        <div className="google-avatar-ring mb-3 rounded-full p-[2.5px]">
          {isWorkspaceConnected && user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Google Account'}
              referrerPolicy="no-referrer"
              className="h-14 w-14 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--google-blue)] font-display text-lg font-semibold text-white dark:bg-[#1A73E8]">
              {avatarInitial}
            </div>
          )}
        </div>

        <p className="font-display text-base font-medium text-[var(--text-primary)]">
          {isWorkspaceConnected && user?.displayName ? user.displayName : 'Workspace Profile'}
        </p>
        <p className="mt-0.5 max-w-full truncate text-xs text-[var(--text-secondary)]">
          {isWorkspaceConnected && user?.email ? user.email : 'Not signed in to Workspace'}
        </p>

        <div className="mt-4 flex flex-col items-center gap-2.5">
          {!isWorkspaceConnected && (
            <GoogleSignInButton
              onClick={() => void signInWithGoogle()}
              isLoading={isSigningIn}
              compact
            />
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenServices();
            }}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] px-4 py-1.5 text-xs font-medium text-[var(--google-blue-strong)] transition-colors hover:bg-[var(--surface-tonal)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] dark:text-[var(--google-blue)]"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">
              {activeCount} of {totalCount} services active
            </span>
          </button>
        </div>
      </div>

      <div className="mt-2.5 space-y-1">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex w-full items-center justify-between rounded-2xl px-4 py-2.5 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          <span className="flex items-center gap-3">
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            )}
            <span>Appearance</span>
          </span>
          <span className="text-xs text-[var(--text-secondary)]">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenSettings();
          }}
          className="flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
        >
          <Settings className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
          <span>Workspace Settings</span>
        </button>

        {isWorkspaceConnected && (
          <button
            type="button"
            onClick={() => {
              onClose();
              void signOutWorkspace();
            }}
            className="flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
          >
            <LogOut className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <span>Sign out of Google Workspace</span>
          </button>
        )}
      </div>
    </div>
  );
};
