import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Captions,
  CaptionsOff,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  RefreshCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useServices } from '../../context/ServicesContext';
import {
  VOICE_PRESET_OPTIONS,
  type LiveCaptionEntry,
  type VoiceMode,
  type VoicePresetId,
  type VoiceSessionStatus,
} from '../../types/voice';
import { GeminiSparkleIcon, GoogleGIcon, GoogleServiceIcon } from '../icons/GoogleServiceIcons';
import { GeminiLiveOrb } from './GeminiLiveOrb';

interface GeminiLiveOverlayProps {
  mode: VoiceMode;
  status: VoiceSessionStatus;
  actingServiceLabel: string | null;
  isMuted: boolean;
  captionsEnabled: boolean;
  captions: LiveCaptionEntry[];
  voicePreset: VoicePresetId;
  fallbackNotice: string | null;
  micPermissionError: string | null;
  standardSpeakReplies: boolean;
  standardInterimTranscript: string;
  inputLevelRef: React.RefObject<number>;
  outputLevelRef: React.RefObject<number>;
  onToggleMute: () => void;
  onToggleCaptions: () => void;
  onSelectVoicePreset: (voice: VoicePresetId) => void;
  onToggleStandardSpeak: () => void;
  onTriggerStandardDictation: () => void;
  onSwitchToStandardVoice: () => void;
  onRetryLive: () => void;
  onDismissFallbackNotice: () => void;
  onMinimize: () => void;
  onEnd: () => void;
}

export const GeminiLiveOverlay: React.FC<GeminiLiveOverlayProps> = ({
  mode,
  status,
  actingServiceLabel,
  isMuted,
  captionsEnabled,
  captions,
  voicePreset,
  fallbackNotice,
  micPermissionError,
  standardSpeakReplies,
  standardInterimTranscript,
  inputLevelRef,
  outputLevelRef,
  onToggleMute,
  onToggleCaptions,
  onSelectVoicePreset,
  onToggleStandardSpeak,
  onTriggerStandardDictation,
  onSwitchToStandardVoice,
  onRetryLive,
  onDismissFallbackNotice,
  onMinimize,
  onEnd,
}) => {
  const { activeCount, totalCount } = useServices();
  const [isVoiceMenuOpen, setIsVoiceMenuOpen] = useState(false);

  const voiceMenuRef = useRef<HTMLDivElement | null>(null);
  const captionsScrollRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll rolling live captions
  useEffect(() => {
    const el = captionsScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [captions, standardInterimTranscript]);

  // Close voice selector popover on outside click / Escape
  useEffect(() => {
    if (!isVoiceMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (voiceMenuRef.current && !voiceMenuRef.current.contains(e.target as Node)) {
        setIsVoiceMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsVoiceMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isVoiceMenuOpen]);

  const statusHeading = (() => {
    if (micPermissionError) return 'Microphone permission needed';
    if (status === 'connecting') return 'Connecting to Gemini Live...';
    if (status === 'acting' && actingServiceLabel) return `${actingServiceLabel}...`;
    if (status === 'acting') return 'Acting on Google services...';
    if (status === 'thinking') return 'Thinking...';
    if (status === 'speaking') return 'Speaking';
    if (isMuted) return 'Microphone muted';
    if (mode === 'standard') {
      return status === 'listening' ? 'Listening...' : 'Tap mic to speak';
    }
    if (status === 'listening') return 'Listening';
    return 'Session paused';
  })();

  const statusSubcopy = (() => {
    if (micPermissionError) return 'Allow mic access to talk directly with Google Services Manager.';
    if (mode === 'standard') {
      return standardInterimTranscript
        ? `"${standardInterimTranscript}"`
        : 'Standard Voice mode uses dictation with full Google Workspace orchestration.';
    }
    if (status === 'speaking') return 'Speak anytime to interrupt and redirect the Manager.';
    if (status === 'acting') return 'Running your Google Workspace action cards live in the thread.';
    if (status === 'connecting') return `Preparing ${voicePreset} voice with ${activeCount} active Google services...`;
    if (isMuted) return 'Unmute your microphone to continue talking.';
    return `Speak naturally · ${activeCount} of ${totalCount} Google services ready`;
  })();

  const activeVoiceOption =
    VOICE_PRESET_OPTIONS.find((v) => v.id === voicePreset) ?? VOICE_PRESET_OPTIONS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gemini Live Voice Conversation"
      className="animate-voice-overlay-enter fixed inset-0 z-50 flex flex-col justify-between bg-[#0B101D]/90 text-white backdrop-blur-xl"
    >
      {/* Subtle Top Gemini Atmospheric Radial Tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(66,133,244,0.22),rgba(155,114,203,0.12)_45%,transparent_75%)]"
      />

      {/* Top Overlay Header Bar */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
            <GeminiSparkleIcon size={20} animated idSuffix="live-header" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display truncate text-base font-medium tracking-[-0.01em] text-white">
                {mode === 'live' ? 'Gemini Live' : 'Standard Voice'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    status === 'error'
                      ? 'bg-[#EA4335]'
                      : status === 'connecting'
                        ? 'bg-[#FBBC04]'
                        : 'bg-[#34A853]'
                  }`}
                />
                <span className="tabular-nums">
                  {activeCount}/{totalCount} Services
                </span>
              </span>
            </div>
            <p className="truncate text-xs text-white/65">
              Google Services Manager · Voice: {activeVoiceOption.label}
            </p>
          </div>
        </div>

        {/* Top-Right Controls: Voice Selector & Minimize */}
        <div className="flex shrink-0 items-center gap-2">
          <div ref={voiceMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsVoiceMenuOpen((prev) => !prev)}
              aria-expanded={isVoiceMenuOpen}
              aria-label="Choose Manager voice"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 text-xs font-medium text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
              <span className="hidden sm:inline">{activeVoiceOption.label}</span>
            </button>

            {isVoiceMenuOpen && (
              <div
                role="menu"
                aria-label="Gemini Live voice presets"
                className="animate-popover-enter absolute right-0 top-12 z-30 w-64 rounded-[22px] border border-white/15 bg-[#161B2B]/98 p-2 shadow-2xl backdrop-blur-xl"
              >
                <div className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-white/55">
                  Manager Voice
                </div>
                <div className="space-y-0.5">
                  {VOICE_PRESET_OPTIONS.map((option) => {
                    const selected = option.id === voicePreset;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          onSelectVoicePreset(option.id);
                          setIsVoiceMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left transition-colors ${
                          selected
                            ? 'bg-[#4285F4]/25 text-white'
                            : 'text-white/85 hover:bg-white/10'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-medium">{option.label}</div>
                          <div className="text-[11px] text-white/60">{option.tone}</div>
                        </div>
                        {selected && (
                          <Check className="h-4 w-4 shrink-0 text-[#8AB4F8]" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {mode === 'standard' && (
                  <div className="mt-2 border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={onToggleStandardSpeak}
                      className="flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-xs text-white/85 hover:bg-white/10"
                    >
                      <span className="flex items-center gap-2">
                        {standardSpeakReplies ? (
                          <Volume2 className="h-4 w-4 text-[#8AB4F8]" aria-hidden="true" />
                        ) : (
                          <VolumeX className="h-4 w-4 text-white/50" aria-hidden="true" />
                        )}
                        <span>Speak Manager summaries</span>
                      </span>
                      <span className="text-[11px] font-medium text-[#A8C7FA]">
                        {standardSpeakReplies ? 'On' : 'Off'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize to floating voice bar"
            title="Minimize to floating mini bar"
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 text-xs font-medium text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8]"
          >
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Minimize</span>
          </button>
        </div>
      </header>

      {/* Center Stage: Fallback Pill + Orb / Mic Error + Rolling Captions */}
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[760px] flex-1 flex-col items-center justify-center gap-5 overflow-hidden px-4 py-2 sm:px-6">
        {/* Non-blocking Quota / Timeout Fallback Pill */}
        {fallbackNotice && (
          <div
            role="status"
            className="animate-view-enter flex max-w-full items-center gap-2.5 rounded-full border border-[#FBBC04]/35 bg-[#FBBC04]/15 px-4 py-1.5 text-xs font-medium text-[#FDE293]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate sm:whitespace-normal">{fallbackNotice}</span>
            <button
              type="button"
              onClick={onDismissFallbackNotice}
              aria-label="Dismiss voice notice"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full hover:bg-white/15"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Microphone Permission Guidance Card OR Audio-Reactive Gemini Orb */}
        {micPermissionError ? (
          <div
            role="alert"
            className="w-full max-w-md rounded-[28px] border border-white/15 bg-white/8 p-6 text-center shadow-2xl backdrop-blur-md"
          >
            <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EA4335]/20 text-[#F28B82]">
              <MicOff className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-medium text-white">
              Microphone access is needed
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-white/75">{micPermissionError}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onRetryLive}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#8AB4F8] px-5 text-sm font-medium text-[#041E49] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry Mic</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToStandardVoice}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 text-sm font-medium text-white transition-colors hover:bg-white/15"
              >
                <span>Standard Voice</span>
              </button>
              <button
                type="button"
                onClick={onEnd}
                className="inline-flex h-10 items-center rounded-full px-4 text-sm font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              >
                <span>Switch to Text</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <GeminiLiveOrb
              status={status}
              isMuted={isMuted}
              inputLevelRef={inputLevelRef}
              outputLevelRef={outputLevelRef}
            />

            <h2
              aria-live="polite"
              className="mt-3 font-display text-2xl font-medium tracking-[-0.02em] text-white sm:text-[28px]"
            >
              {statusHeading}
            </h2>
            <p className="mt-1.5 max-w-lg text-sm text-white/70">{statusSubcopy}</p>

            {/* Quick Tap-to-Speak CTA when in Standard Voice Fallback Mode */}
            {mode === 'standard' && (
              <div className="mt-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onTriggerStandardDictation}
                  disabled={status === 'listening' || status === 'thinking'}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[#4285F4] via-[#9B72CB] to-[#D96570] px-5 text-sm font-medium text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                >
                  {status === 'thinking' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {status === 'listening'
                      ? 'Listening...'
                      : status === 'thinking'
                        ? 'Coordinating...'
                        : 'Tap to Speak'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleStandardSpeak}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 text-xs font-medium text-white/90 hover:bg-white/15"
                >
                  {standardSpeakReplies ? (
                    <Volume2 className="h-4 w-4 text-[#A8C7FA]" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-white/55" aria-hidden="true" />
                  )}
                  <span>{standardSpeakReplies ? 'Audio reply On' : 'Audio reply Off'}</span>
                </button>
              </div>
            )}

            {mode === 'live' && status === 'idle' && (
              <button
                type="button"
                onClick={onRetryLive}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-[#8AB4F8] px-5 text-sm font-medium text-[#041E49] hover:opacity-90"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Resume Live Voice</span>
              </button>
            )}
          </div>
        )}

        {/* Toggleable Rolling Live Captions & Service Action Pills */}
        {captionsEnabled && (
          <section
            aria-label="Live captions and service actions"
            className="w-full max-w-[660px] overflow-hidden rounded-[24px] border border-white/12 bg-white/[0.06] backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px] font-medium text-white/60">
              <span>Live Captions &amp; Workspace Actions</span>
              <span>Synced to Manager Home</span>
            </div>

            <div
              ref={captionsScrollRef}
              className="workspace-scroll max-h-40 space-y-2 overflow-y-auto px-4 py-3 sm:max-h-48"
            >
              {captions.length === 0 && !standardInterimTranscript ? (
                <p className="py-2 text-center text-xs text-white/50">
                  Try saying: &ldquo;Find a highly rated coffee shop near Union Square and draft a
                  Calendar invite with a Meet link.&rdquo;
                </p>
              ) : (
                captions.map((entry) => {
                  if (entry.role === 'action') {
                    const isRunning = entry.stepStatus === 'running';
                    const isPaused = entry.stepStatus === 'paused';
                    return (
                      <div key={entry.id} className="flex justify-center">
                        <span
                          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
                            isPaused
                              ? 'border-[#FBBC04]/40 bg-[#FBBC04]/15 text-[#FDE293]'
                              : 'border-white/15 bg-white/10 text-white/90'
                          }`}
                        >
                          {entry.serviceId === 'search' ? (
                            <GoogleGIcon size={13} />
                          ) : entry.serviceId ? (
                            <GoogleServiceIcon serviceId={entry.serviceId} size={13} />
                          ) : (
                            <GeminiSparkleIcon size={13} idSuffix="cap-act" />
                          )}
                          <span>{entry.text}</span>
                          {isRunning && (
                            <Loader2 className="h-3 w-3 animate-spin text-[#8AB4F8]" aria-hidden="true" />
                          )}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={entry.id}
                      className={`flex ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed ${
                          entry.role === 'user'
                            ? 'bg-[#4285F4]/30 text-white'
                            : 'bg-white/10 text-white/95'
                        }`}
                      >
                        <span className="mr-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                          {entry.role === 'user' ? 'You' : 'Manager'}
                        </span>
                        <span>{entry.text}</span>
                      </div>
                    </div>
                  );
                })
              )}

              {standardInterimTranscript && (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl bg-[#4285F4]/20 px-3.5 py-2 text-[13px] italic text-white/85">
                    {standardInterimTranscript}...
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Material 3 Bottom Control Dock */}
      <footer className="relative z-10 flex items-center justify-center px-4 pb-6 pt-3 sm:pb-8">
        <div className="flex items-center gap-2.5 rounded-full border border-white/15 bg-white/10 p-2 shadow-2xl backdrop-blur-xl sm:gap-3 sm:p-2.5">
          {/* Mute / Unmute Mic (or Dictate in Standard mode) */}
          <button
            type="button"
            onClick={mode === 'standard' ? onTriggerStandardDictation : onToggleMute}
            aria-label={
              mode === 'standard'
                ? 'Speak to Manager'
                : isMuted
                  ? 'Unmute microphone'
                  : 'Mute microphone'
            }
            aria-pressed={mode === 'live' ? isMuted : status === 'listening'}
            title={
              mode === 'standard'
                ? 'Tap to speak'
                : isMuted
                  ? 'Unmute microphone'
                  : 'Mute microphone'
            }
            className={`inline-flex h-12 w-12 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8] ${
              isMuted
                ? 'bg-[#EA4335]/25 text-[#F28B82] hover:bg-[#EA4335]/35'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            {isMuted ? (
              <MicOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Mic className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          {/* Toggle Live Captions */}
          <button
            type="button"
            onClick={onToggleCaptions}
            aria-label={captionsEnabled ? 'Hide live captions' : 'Show live captions'}
            aria-pressed={captionsEnabled}
            title={captionsEnabled ? 'Hide captions' : 'Show captions'}
            className={`inline-flex h-12 w-12 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8] ${
              captionsEnabled
                ? 'bg-[#8AB4F8]/25 text-[#A8C7FA] hover:bg-[#8AB4F8]/35'
                : 'bg-white/10 text-white/75 hover:bg-white/20 hover:text-white'
            }`}
          >
            {captionsEnabled ? (
              <Captions className="h-5 w-5" aria-hidden="true" />
            ) : (
              <CaptionsOff className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          {/* Minimize to Floating Mini Bar */}
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize voice overlay to mini bar"
            title="Minimize to mini bar"
            className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white/85 transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8]"
          >
            <Minimize2 className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Prominent Red End Session Pill */}
          <button
            type="button"
            onClick={onEnd}
            aria-label="End voice conversation"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-[#EA4335] px-5 text-sm font-medium text-white shadow-lg transition-colors hover:bg-[#D93025] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <PhoneOff className="h-4 w-4" aria-hidden="true" />
            <span>End</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
