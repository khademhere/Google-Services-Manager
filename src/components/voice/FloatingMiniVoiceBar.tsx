import React from 'react';
import { Maximize2, Mic, MicOff, PhoneOff } from 'lucide-react';
import type { LiveCaptionEntry, VoiceMode, VoiceSessionStatus } from '../../types/voice';
import { MiniVoiceBars } from './GeminiLiveOrb';

interface FloatingMiniVoiceBarProps {
  mode: VoiceMode;
  status: VoiceSessionStatus;
  actingServiceLabel: string | null;
  isMuted: boolean;
  latestCaption?: LiveCaptionEntry;
  inputLevelRef: React.RefObject<number>;
  outputLevelRef: React.RefObject<number>;
  placement?: 'inline' | 'floating';
  onToggleMute: () => void;
  onTriggerStandardDictation: () => void;
  onExpand: () => void;
  onEnd: () => void;
}

/**
 * Compact floating Gemini Live pill docked cleanly above the prompt bar on Manager Home
 * (inline centered with zero overlap) or floating bottom-center inside the main pane on other tabs.
 */
export const FloatingMiniVoiceBar: React.FC<FloatingMiniVoiceBarProps> = ({
  mode,
  status,
  actingServiceLabel,
  isMuted,
  latestCaption,
  inputLevelRef,
  outputLevelRef,
  placement = 'floating',
  onToggleMute,
  onTriggerStandardDictation,
  onExpand,
  onEnd,
}) => {
  const statusLabel = (() => {
    if (status === 'connecting') return 'Connecting...';
    if (status === 'acting' && actingServiceLabel) return `${actingServiceLabel}...`;
    if (status === 'acting') return 'Acting on service...';
    if (status === 'thinking') return 'Thinking...';
    if (status === 'speaking') return 'Speaking';
    if (isMuted) return 'Muted';
    if (mode === 'standard') return status === 'listening' ? 'Listening...' : 'Standard Voice';
    if (status === 'listening') return 'Listening';
    return 'Voice Paused';
  })();

  const isBarActive = status !== 'idle' && status !== 'error';

  const wrapperClass =
    placement === 'inline'
      ? 'animate-voice-bar-enter mx-auto mb-2.5 w-full max-w-[540px]'
      : 'animate-voice-bar-enter pointer-events-none absolute bottom-4 left-1/2 z-40 w-[calc(100%-24px)] max-w-[540px] -translate-x-1/2 sm:bottom-5 sm:w-[calc(100%-32px)]';

  return (
    <div
      role="region"
      aria-label="Active voice session mini bar"
      className={wrapperClass}
    >
      <div
        data-active={isBarActive}
        className="gemini-active-ring gemini-active-glow pointer-events-auto flex items-center justify-between gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)]/95 p-1.5 pl-3 shadow-[var(--shadow-popover)] backdrop-blur-xl sm:gap-2.5 sm:pl-3.5"
      >
        {/* Left: Audio-Reactive Mini Bars + Status & Latest Snippet */}
        <button
          type="button"
          onClick={onExpand}
          title="Expand Gemini Live view"
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity active:opacity-80 focus-visible:outline-none sm:gap-3"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-tonal)]">
            <MiniVoiceBars
              status={status}
              isMuted={isMuted}
              inputLevelRef={inputLevelRef}
              outputLevelRef={outputLevelRef}
            />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate font-display text-xs font-medium text-[var(--text-primary)]">
                {statusLabel}
              </span>
              <span className="hidden rounded-full bg-[var(--surface-tonal)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] sm:inline-block">
                {mode === 'live' ? 'Gemini Live' : 'Standard'}
              </span>
            </div>
            {latestCaption?.text && (
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                {latestCaption.text}
              </p>
            )}
          </div>
        </button>

        {/* Right: Quick Mute/Speak, Expand, and Red End Controls */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={mode === 'standard' ? onTriggerStandardDictation : onToggleMute}
            aria-label={
              mode === 'standard'
                ? 'Tap to speak'
                : isMuted
                  ? 'Unmute microphone'
                  : 'Mute microphone'
            }
            title={
              mode === 'standard'
                ? 'Tap to speak'
                : isMuted
                  ? 'Unmute microphone'
                  : 'Mute microphone'
            }
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)] ${
              isMuted
                ? 'bg-[#FCE8E6] text-[#C5221F] dark:bg-[#EA4335]/20 dark:text-[#F28B82]'
                : 'bg-[var(--surface-tonal)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            {isMuted ? (
              <MicOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Mic className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onExpand}
            aria-label="Expand to full-screen voice overlay"
            title="Expand Live Voice"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-tonal)] text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--google-blue)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onEnd}
            aria-label="End voice session"
            title="End voice session"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#EA4335] px-3 text-xs font-medium text-white transition-all hover:bg-[#D93025] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA4335]"
          >
            <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">End</span>
          </button>
        </div>
      </div>
    </div>
  );
};
