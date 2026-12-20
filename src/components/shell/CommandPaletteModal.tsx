import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Brain,
  Compass,
  Keyboard,
  MessageSquare,
  Moon,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import { NAVIGATION_VIEWS } from '../../data/googleServices';
import type { ChatSessionRecord, SmartRoutine } from '../../types/chat';
import type { GoogleServiceId, ThemeMode, WorkspaceViewId } from '../../types/workspace';
import {
  buildGlobalPaletteGroups,
  flattenPaletteGroups,
  type GlobalPaletteItem,
} from '../../utils/commandPalette';
import { GeminiSparkleIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeView: WorkspaceViewId;
  theme: ThemeMode;
  highThinkingEnabled: boolean;
  isVoiceOpen: boolean;
  routines: SmartRoutine[];
  sessions: ChatSessionRecord[];
  activeSessionId: string;
  onNavigate: (view: WorkspaceViewId) => void;
  onInspectService: (serviceId: GoogleServiceId) => void;
  onRunRoutine: (routine: SmartRoutine) => void;
  onSelectSession: (sessionId: string) => void;
  onNewSession: () => void;
  onToggleTheme: () => void;
  onToggleHighThinking: () => void;
  onStartOrToggleVoice: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onAskManager: (promptText: string) => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  activeView,
  theme,
  highThinkingEnabled,
  isVoiceOpen,
  routines,
  sessions,
  activeSessionId,
  onNavigate,
  onInspectService,
  onRunRoutine,
  onSelectSession,
  onNewSession,
  onToggleTheme,
  onToggleHighThinking,
  onStartOrToggleVoice,
  onOpenSettings,
  onOpenShortcuts,
  onAskManager,
}) => {
  const { services, enabledServiceIds } = useServices();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeOptionRef = useRef<HTMLButtonElement | null>(null);

  const groups = useMemo(
    () =>
      buildGlobalPaletteGroups(query, {
        services,
        enabledServiceIds,
        views: NAVIGATION_VIEWS,
        routines,
        sessions,
        activeSessionId,
        activeView,
        theme,
        highThinkingEnabled,
        isVoiceOpen,
      }),
    [
      query,
      services,
      enabledServiceIds,
      routines,
      sessions,
      activeSessionId,
      activeView,
      theme,
      highThinkingEnabled,
      isVoiceOpen,
    ]
  );

  const flatItems = useMemo(() => flattenPaletteGroups(groups), [groups]);
  const trimmedQuery = query.trim();
  const hasAskFallback = trimmedQuery.length > 0;
  const totalSelectable = flatItems.length + (hasAskFallback ? 1 : 0);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    activeOptionRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  if (!isOpen) return null;

  const executeItem = (item: GlobalPaletteItem) => {
    onClose();
    if (item.kind === 'view' && item.targetView) {
      onNavigate(item.targetView);
    } else if (item.kind === 'service' && item.serviceId) {
      onInspectService(item.serviceId);
    } else if (item.kind === 'routine' && item.routineId) {
      const target = routines.find((r) => r.id === item.routineId);
      if (target) onRunRoutine(target);
    } else if (item.kind === 'session' && item.sessionId) {
      onSelectSession(item.sessionId);
    } else if (item.kind === 'action') {
      if (item.actionId === 'new-session') onNewSession();
      else if (item.actionId === 'toggle-theme') onToggleTheme();
      else if (item.actionId === 'toggle-thinking') onToggleHighThinking();
      else if (item.actionId === 'toggle-voice') onStartOrToggleVoice();
      else if (item.actionId === 'open-settings') onOpenSettings();
      else if (item.actionId === 'open-shortcuts') onOpenShortcuts();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (totalSelectable > 0) {
        setActiveIndex((prev) => (prev + 1) % totalSelectable);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (totalSelectable > 0) {
        setActiveIndex((prev) => (prev - 1 + totalSelectable) % totalSelectable);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (activeIndex < flatItems.length && flatItems[activeIndex]) {
        executeItem(flatItems[activeIndex]);
      } else if (trimmedQuery) {
        onClose();
        onAskManager(trimmedQuery);
      }
    }
  };

  const renderItemIcon = (item: GlobalPaletteItem) => {
    if (item.kind === 'service' && item.serviceId) {
      return <GoogleServiceIcon serviceId={item.serviceId} size={18} />;
    }
    if (item.kind === 'routine') {
      return <Play className="h-4 w-4 fill-current text-[var(--google-blue)]" aria-hidden="true" />;
    }
    if (item.kind === 'session') {
      return <MessageSquare className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />;
    }
    if (item.kind === 'view') {
      return <Compass className="h-4 w-4 text-[var(--google-blue)]" aria-hidden="true" />;
    }
    switch (item.actionId) {
      case 'new-session':
        return <Plus className="h-4 w-4 text-[var(--google-blue)]" aria-hidden="true" />;
      case 'toggle-voice':
        return <AudioLines className="h-4 w-4 text-[var(--gemini-mid)]" aria-hidden="true" />;
      case 'toggle-thinking':
        return highThinkingEnabled ? (
          <Zap className="h-4 w-4 text-[#FBBC04]" aria-hidden="true" />
        ) : (
          <Brain className="h-4 w-4 text-[var(--google-blue)]" aria-hidden="true" />
        );
      case 'toggle-theme':
        return theme === 'dark' ? (
          <Sun className="h-4 w-4 text-[#FBBC04]" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
        );
      case 'open-shortcuts':
        return <Keyboard className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />;
      default:
        return <SlidersHorizontal className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />;
    }
  };

  let runningIndex = -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-3 pt-4 sm:px-4 sm:pt-[10vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Command Palette"
        className="animate-modal-enter gemini-focus-ring gemini-focus-glow w-full max-w-[600px] rounded-[28px] border border-transparent bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)]"
        data-focused="true"
      >
        <div className="flex flex-col overflow-hidden rounded-[inherit]">
        {/* Top Search Input Row */}
        <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5 sm:px-5">
          <Search
            className="h-[18px] w-[18px] shrink-0 text-[var(--google-blue)]"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Jump to a Google service, run a routine, switch session, or ask Manager..."
            aria-label="Search commands, services, routines, and sessions"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-listbox"
            className="w-full min-w-0 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-[15px]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tonal)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Palette"
            className="hidden shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-tonal)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] sm:inline-block"
          >
            Esc
          </button>
        </div>

        {/* Grouped Results List */}
        <div
          id="command-palette-listbox"
          role="listbox"
          aria-label="Command Palette results"
          className="workspace-scroll max-h-[min(62dvh,460px)] overflow-y-auto p-2"
        >
          {groups.map((group) => (
            <div key={group.id} className="mb-2 last:mb-0">
              <div className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  runningIndex += 1;
                  const itemIndex = runningIndex;
                  const isHighlighted = itemIndex === activeIndex;

                  return (
                    <button
                      key={item.id}
                      ref={isHighlighted ? activeOptionRef : null}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseEnter={() => setActiveIndex(itemIndex)}
                      onClick={() => executeItem(item)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors duration-100 active:scale-[0.99] ${
                        isHighlighted
                          ? 'bg-[var(--surface-tonal)] text-[var(--text-primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--surface-tonal)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-rail)]">
                          {renderItemIcon(item)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {item.label}
                            </span>
                            {item.routineServiceIds && item.routineServiceIds.length > 0 && (
                              <span className="hidden items-center -space-x-1 sm:inline-flex">
                                {item.routineServiceIds.slice(0, 3).map((svcId) => (
                                  <span
                                    key={svcId}
                                    className="flex h-4 w-4 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)]"
                                  >
                                    <GoogleServiceIcon serviceId={svcId} size={10} />
                                  </span>
                                ))}
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-[var(--text-secondary)]">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {item.badge && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                              item.badge === 'Paused'
                                ? 'bg-[var(--surface-hover)] text-[var(--text-muted)]'
                                : item.badge === 'Active' ||
                                    item.badge === 'Current' ||
                                    item.badge === 'Run'
                                  ? 'bg-[var(--surface-active-pill)] text-[var(--text-on-active-pill)]'
                                  : 'bg-[var(--surface-tonal)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                        {item.shortcut && (
                          <kbd className="hidden rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--text-muted)] sm:inline-block">
                            {item.shortcut}
                          </kbd>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Ask Manager Directly Fallback / Direct Prompt Option */}
          {hasAskFallback && (
            <div className="mt-1 border-t border-[var(--border-hairline)] pt-2">
              <button
                ref={activeIndex === flatItems.length ? activeOptionRef : null}
                type="button"
                role="option"
                aria-selected={activeIndex === flatItems.length}
                onMouseEnter={() => setActiveIndex(flatItems.length)}
                onClick={() => {
                  onClose();
                  onAskManager(trimmedQuery);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors ${
                  activeIndex === flatItems.length
                    ? 'bg-[var(--surface-tonal)]'
                    : 'hover:bg-[var(--surface-tonal)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-active-pill)]/50">
                    <GeminiSparkleIcon size={17} idSuffix="palette-ask" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                      Ask Manager: &ldquo;{trimmedQuery}&rdquo;
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Send directly to Google Services Manager chat
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[var(--google-blue)]" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Footer Keyboard Hints */}
        <div className="hidden items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--surface-tonal)]/60 px-4 py-2 text-[11px] text-[var(--text-muted)] sm:flex">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-0.5 font-mono text-[10px]">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-1.5 py-0.5 font-mono text-[10px]">
                ↵
              </kbd>
              Select
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShortcuts();
            }}
            className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Shortcuts (?)</span>
          </button>
        </div>
        </div>
      </div>
    </div>
  );
};
