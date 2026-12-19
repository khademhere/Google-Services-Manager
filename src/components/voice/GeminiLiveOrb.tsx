import React, { useEffect, useRef } from 'react';
import type { VoiceSessionStatus } from '../../types/voice';
import { GeminiSparkleIcon } from '../icons/GoogleServiceIcons';

interface GeminiLiveOrbProps {
  status: VoiceSessionStatus;
  isMuted: boolean;
  inputLevelRef: React.RefObject<number>;
  outputLevelRef: React.RefObject<number>;
}

/**
 * Audio-reactive Gemini Gradient Orb & Waveform driven via requestAnimationFrame
 * using compositor-only transform/opacity updates (zero 60Hz React re-renders).
 */
export const GeminiLiveOrb: React.FC<GeminiLiveOrbProps> = ({
  status,
  isMuted,
  inputLevelRef,
  outputLevelRef,
}) => {
  const outerHaloRef = useRef<HTMLDivElement | null>(null);
  const middleRingRef = useRef<HTMLDivElement | null>(null);
  const coreOrbRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let smoothed = 0;

    const tick = (timeMs: number) => {
      const t = timeMs * 0.001;
      const inLevel = isMuted ? 0 : inputLevelRef.current ?? 0;
      const outLevel = outputLevelRef.current ?? 0;
      const rawEnergy = Math.max(inLevel, outLevel);

      // Gentle ambient breath depending on voice state
      const ambient =
        status === 'connecting' || status === 'thinking' || status === 'acting'
          ? 0.22 + Math.sin(t * 3.4) * 0.1
          : status === 'speaking'
            ? 0.28 + Math.sin(t * 5.2) * 0.1
            : status === 'listening' && !isMuted
              ? 0.12 + Math.sin(t * 2.1) * 0.05
              : 0.04;

      const target = reducedMotion ? 0.1 : Math.min(1, Math.max(ambient, rawEnergy));
      smoothed = smoothed + (target - smoothed) * 0.18;

      if (outerHaloRef.current) {
        const haloScale = 1 + smoothed * 0.42;
        outerHaloRef.current.style.transform = `scale(${haloScale.toFixed(3)})`;
        outerHaloRef.current.style.opacity = `${(0.24 + smoothed * 0.45).toFixed(3)}`;
      }

      if (middleRingRef.current) {
        const ringScale = 1 + smoothed * 0.22;
        const angle = reducedMotion ? 0 : (t * (status === 'acting' ? 55 : 22)) % 360;
        middleRingRef.current.style.transform = `scale(${ringScale.toFixed(3)}) rotate(${angle.toFixed(1)}deg)`;
      }

      if (coreOrbRef.current) {
        const coreScale = 1 + smoothed * 0.1;
        coreOrbRef.current.style.transform = `scale(${coreScale.toFixed(3)})`;
      }

      const barMultipliers = [0.55, 0.85, 1.0, 0.85, 0.55];
      for (let i = 0; i < barRefs.current.length; i += 1) {
        const el = barRefs.current[i];
        if (!el) continue;
        const phase = Math.sin(t * (status === 'speaking' ? 8 : 5.5) + i * 1.15) * 0.5 + 0.5;
        const barScale = reducedMotion
          ? 0.35
          : Math.max(0.22, Math.min(1.15, (0.24 + smoothed * 0.95) * barMultipliers[i] * (0.65 + phase * 0.55)));
        el.style.transform = `scaleY(${barScale.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [inputLevelRef, isMuted, outputLevelRef, status]);

  const isErrorOrIdle = status === 'error' || (status === 'idle' && isMuted);

  return (
    <div
      aria-hidden="true"
      className="relative flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52"
    >
      {/* Ambient Outer Gemini Glow Halo */}
      <div
        ref={outerHaloRef}
        className={`absolute inset-0 rounded-full blur-2xl transition-opacity duration-300 ${
          isErrorOrIdle
            ? 'bg-slate-500/20'
            : 'bg-gradient-to-tr from-[#4285F4]/45 via-[#9B72CB]/45 to-[#D96570]/40'
        }`}
      />

      {/* Rotating Conic Gemini Ring */}
      <div
        ref={middleRingRef}
        className={`absolute inset-4 rounded-full p-[2px] ${
          isErrorOrIdle
            ? 'bg-white/15'
            : 'bg-[conic-gradient(from_180deg_at_50%_50%,#4285F4_0deg,#9B72CB_125deg,#D96570_245deg,#4285F4_360deg)]'
        }`}
      >
        <div className="h-full w-full rounded-full bg-[#0E1320]/90" />
      </div>

      {/* Central Luminous Core with Synchronized Waveform Bars */}
      <div
        ref={coreOrbRef}
        className={`relative flex h-28 w-28 flex-col items-center justify-center rounded-full shadow-[0_0_48px_rgba(66,133,244,0.35)] sm:h-32 sm:w-32 ${
          isErrorOrIdle
            ? 'bg-gradient-to-br from-slate-700 to-slate-800'
            : 'bg-gradient-to-br from-[#4285F4] via-[#9B72CB] to-[#D96570]'
        }`}
      >
        <div className="absolute inset-[2px] rounded-full bg-gradient-to-b from-white/25 via-transparent to-black/25" />

        <GeminiSparkleIcon size={22} idSuffix="live-orb" className="relative mb-2 opacity-95" />

        <div className="relative flex h-7 items-center gap-1.5">
          {[0, 1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              ref={(el) => {
                barRefs.current[idx] = el;
              }}
              className="block h-6 w-1 rounded-full bg-white/95 will-change-transform"
            />
          ))}
        </div>
      </div>
    </div>
  );
};

interface MiniVoiceBarsProps {
  status: VoiceSessionStatus;
  isMuted: boolean;
  inputLevelRef: React.RefObject<number>;
  outputLevelRef: React.RefObject<number>;
}

/**
 * Compact 4-bar audio-reactive Gemini equalizer for the Floating Mini Voice Bar.
 */
export const MiniVoiceBars: React.FC<MiniVoiceBarsProps> = ({
  status,
  isMuted,
  inputLevelRef,
  outputLevelRef,
}) => {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let smoothed = 0;

    const tick = (timeMs: number) => {
      const t = timeMs * 0.001;
      const inLevel = isMuted ? 0 : inputLevelRef.current ?? 0;
      const outLevel = outputLevelRef.current ?? 0;
      const ambient =
        status === 'speaking' || status === 'acting' || status === 'thinking'
          ? 0.35
          : status === 'listening' && !isMuted
            ? 0.18
            : 0.06;
      const target = reducedMotion ? 0.25 : Math.min(1, Math.max(ambient, inLevel, outLevel));
      smoothed = smoothed + (target - smoothed) * 0.2;

      const weights = [0.65, 1.0, 0.85, 0.6];
      for (let i = 0; i < barRefs.current.length; i += 1) {
        const el = barRefs.current[i];
        if (!el) continue;
        const wave = Math.sin(t * 7 + i * 1.3) * 0.45 + 0.55;
        const scale = reducedMotion
          ? 0.45
          : Math.max(0.24, Math.min(1, (0.22 + smoothed * 0.9) * weights[i] * wave));
        el.style.transform = `scaleY(${scale.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [inputLevelRef, isMuted, outputLevelRef, status]);

  return (
    <div aria-hidden="true" className="flex h-5 items-center gap-[3px]">
      {['#4285F4', '#7B82E8', '#9B72CB', '#D96570'].map((color, idx) => (
        <span
          key={color}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          style={{ backgroundColor: isMuted ? '#9AA0A6' : color }}
          className="block h-4 w-[3px] rounded-full will-change-transform"
        />
      ))}
    </div>
  );
};
