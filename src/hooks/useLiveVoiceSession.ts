import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../context/ServicesContext';
import type {
  ChatMessage,
  GroundingCitation,
  ManagerActionCard,
  OrchestrationStep,
  OrchestrationStepStatus,
  PausedServiceNotice,
  SmartRoutine,
} from '../types/chat';
import {
  DEFAULT_VOICE_PRESET,
  VOICE_PRESET_OPTIONS,
  type LiveCaptionEntry,
  type VoiceMode,
  type VoicePresetId,
  type VoiceSessionStatus,
  type VoiceTurnSyncUpdate,
  type VoiceViewMode,
} from '../types/voice';
import type { GoogleServiceId } from '../types/workspace';
import {
  base64ToInt16,
  computeRmsAmplitude,
  downsampleFloat32ToInt16Pcm,
  getLiveWebSocketUrl,
  int16PcmToFloat32,
  int16ToBase64,
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
  SILENCE_TIMEOUT_MS,
  SPEECH_ACTIVITY_RMS_THRESHOLD,
  stripMarkdownForSpeech,
} from '../utils/pcmAudio';
import type { RecordActionInput } from './useActivityHistory';

const VOICE_PRESET_STORAGE_KEY = 'gsm_voice_preset';

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<{
      isFinal: boolean;
      0: { transcript: string };
    }>;
  }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function loadSavedVoicePreset(): VoicePresetId {
  if (typeof window === 'undefined') return DEFAULT_VOICE_PRESET;
  try {
    const raw = window.localStorage.getItem(VOICE_PRESET_STORAGE_KEY);
    if (raw && VOICE_PRESET_OPTIONS.some((v) => v.id === raw)) {
      return raw as VoicePresetId;
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_VOICE_PRESET;
}

interface UseLiveVoiceSessionOptions {
  messages: ChatMessage[];
  routines?: SmartRoutine[];
  sessionContextSummary?: string;
  activeSessionId?: string;
  activeSessionTitle?: string;
  onSyncVoiceTurn: (update: VoiceTurnSyncUpdate) => void;
  onSendStandardMessage: (promptText: string) => Promise<string | null>;
  onRecordAction?: (input: RecordActionInput) => void;
  onVoiceActivity?: (title: string, detail: string) => void;
}

export function useLiveVoiceSession({
  messages,
  routines = [],
  sessionContextSummary = '',
  activeSessionId,
  activeSessionTitle,
  onSyncVoiceTurn,
  onSendStandardMessage,
  onRecordAction,
  onVoiceActivity,
}: UseLiveVoiceSessionOptions) {
  const {
    enabledServiceIds,
    isWorkspaceConnected,
    accessToken,
    user,
    refreshServiceSummary,
  } = useServices();

  const [viewMode, setViewMode] = useState<VoiceViewMode>('closed');
  const [mode, setMode] = useState<VoiceMode>('live');
  const [status, setStatus] = useState<VoiceSessionStatus>('idle');
  const [actingServiceLabel, setActingServiceLabel] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [captionsEnabled, setCaptionsEnabled] = useState<boolean>(true);
  const [captions, setCaptions] = useState<LiveCaptionEntry[]>([]);
  const [voicePreset, setVoicePresetState] = useState<VoicePresetId>(loadSavedVoicePreset);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [micPermissionError, setMicPermissionError] = useState<string | null>(null);
  const [standardSpeakReplies, setStandardSpeakReplies] = useState<boolean>(true);
  const [standardInterimTranscript, setStandardInterimTranscript] = useState<string>('');

  // High-frequency audio amplitudes stored in refs (zero 60Hz React re-renders)
  const inputLevelRef = useRef<number>(0);
  const outputLevelRef = useRef<number>(0);

  // Refs for session lifecycle and clean teardown
  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const inputProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeOutputSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const viewModeRef = useRef<VoiceViewMode>(viewMode);
  viewModeRef.current = viewMode;
  const modeRef = useRef<VoiceMode>(mode);
  modeRef.current = mode;
  const statusRef = useRef<VoiceSessionStatus>(status);
  statusRef.current = status;
  const standardSpeakRef = useRef<boolean>(standardSpeakReplies);
  standardSpeakRef.current = standardSpeakReplies;

  // Latest workspace state refs so startSession & callbacks stay fresh
  const enabledServicesRef = useRef<GoogleServiceId[]>(enabledServiceIds);
  enabledServicesRef.current = enabledServiceIds;
  const workspaceConnectedRef = useRef<boolean>(isWorkspaceConnected);
  workspaceConnectedRef.current = isWorkspaceConnected;
  const accessTokenRef = useRef<string | null>(accessToken);
  accessTokenRef.current = accessToken;
  const userDisplayNameRef = useRef<string | undefined>(user?.displayName ?? undefined);
  userDisplayNameRef.current = user?.displayName ?? undefined;
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const routinesRef = useRef<SmartRoutine[]>(routines);
  routinesRef.current = routines;
  const sessionContextSummaryRef = useRef<string>(sessionContextSummary);
  sessionContextSummaryRef.current = sessionContextSummary;
  const activeSessionIdRef = useRef<string | undefined>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const activeSessionTitleRef = useRef<string | undefined>(activeSessionTitle);
  activeSessionTitleRef.current = activeSessionTitle;

  // Current live voice turn accumulators (synced directly into Manager Home chat thread)
  const currentTurnRef = useRef<{
    turnKey: string;
    userTranscript: string;
    assistantTranscript: string;
    hasAssistantStarted: boolean;
    activeToolIds: Set<string>;
  } | null>(null);

  const ensureCurrentTurn = useCallback(() => {
    if (!currentTurnRef.current) {
      currentTurnRef.current = {
        turnKey: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        userTranscript: '',
        assistantTranscript: '',
        hasAssistantStarted: false,
        activeToolIds: new Set<string>(),
      };
    }
    return currentTurnRef.current;
  }, []);

  const stopAllOutputAudio = useCallback(() => {
    for (const source of activeOutputSourcesRef.current) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Already stopped
      }
    }
    activeOutputSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    outputLevelRef.current = 0;
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const teardownMediaAndSocket = useCallback(() => {
    clearSilenceTimer();
    stopAllOutputAudio();

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }

    if (inputProcessorRef.current) {
      try {
        inputProcessorRef.current.onaudioprocess = null;
        inputProcessorRef.current.disconnect();
      } catch {
        // Ignore
      }
      inputProcessorRef.current = null;
    }

    if (inputSourceRef.current) {
      try {
        inputSourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      inputSourceRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      mediaStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      const ctx = inputAudioCtxRef.current;
      inputAudioCtxRef.current = null;
      void ctx.close().catch(() => {});
    }

    if (outputAudioCtxRef.current) {
      const ctx = outputAudioCtxRef.current;
      outputAudioCtxRef.current = null;
      void ctx.close().catch(() => {});
    }

    if (wsRef.current) {
      const sock = wsRef.current;
      wsRef.current = null;
      try {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ type: 'end' }));
        }
        sock.onopen = null;
        sock.onmessage = null;
        sock.onerror = null;
        sock.onclose = null;
        sock.close(1000, 'Ended');
      } catch {
        // Ignore
      }
    }

    inputLevelRef.current = 0;
    outputLevelRef.current = 0;
  }, [clearSilenceTimer, stopAllOutputAudio]);

  const endSession = useCallback(
    (closeOverlay = true) => {
      // Finalize any open turn in chat thread
      if (currentTurnRef.current) {
        onSyncVoiceTurn({
          turnKey: currentTurnRef.current.turnKey,
          isStreaming: false,
        });
        currentTurnRef.current = null;
      }

      teardownMediaAndSocket();
      setStatus('idle');
      setActingServiceLabel(null);
      setIsMuted(false);
      setStandardInterimTranscript('');
      if (closeOverlay) {
        setViewMode('closed');
        setMicPermissionError(null);
      }
    },
    [onSyncVoiceTurn, teardownMediaAndSocket]
  );

  const resetSilenceTimer = useCallback(() => {
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(() => {
      if (viewModeRef.current === 'closed') return;
      setFallbackNotice('Voice session paused after 2 minutes of silence.');
      endSession(false);
      setStatus('idle');
    }, SILENCE_TIMEOUT_MS);
  }, [clearSilenceTimer, endSession]);

  const upsertCaption = useCallback(
    (id: string, role: 'user' | 'assistant' | 'action', text: string, extra?: Partial<LiveCaptionEntry>) => {
      const trimmed = text.trim();
      if (!trimmed && role !== 'action') return;
      setCaptions((prev) => {
        const idx = prev.findIndex((c) => c.id === id);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], text: trimmed || updated[idx].text, ...extra };
          return updated;
        }
        const entry: LiveCaptionEntry = {
          id,
          role,
          text: trimmed,
          timestamp: new Date().toISOString(),
          ...extra,
        };
        return [...prev.slice(-28), entry];
      });
    },
    []
  );

  const schedulePcm24kPlayback = useCallback(
    (base64Audio: string) => {
      try {
        if (!outputAudioCtxRef.current || outputAudioCtxRef.current.state === 'closed') {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          outputAudioCtxRef.current = new AudioCtx({ sampleRate: LIVE_OUTPUT_SAMPLE_RATE });
        }
        const ctx = outputAudioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }

        const pcm16 = base64ToInt16(base64Audio);
        if (pcm16.length === 0) return;
        const floatSamples = int16PcmToFloat32(pcm16);

        // Drive orb & waveform visualization from real output amplitude
        const chunkRms = computeRmsAmplitude(floatSamples);
        outputLevelRef.current = Math.min(1, chunkRms * 3.8);

        const audioBuffer = ctx.createBuffer(1, floatSamples.length, LIVE_OUTPUT_SAMPLE_RATE);
        audioBuffer.copyToChannel(floatSamples, 0);

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);

        const startAt = Math.max(ctx.currentTime + 0.01, nextStartTimeRef.current);
        nextStartTimeRef.current = startAt + audioBuffer.duration;
        activeOutputSourcesRef.current.add(source);

        setStatus((prev) => (prev === 'acting' ? prev : 'speaking'));

        source.onended = () => {
          activeOutputSourcesRef.current.delete(source);
          if (activeOutputSourcesRef.current.size === 0) {
            outputLevelRef.current = 0;
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              setStatus((prev) => (prev === 'acting' ? prev : 'listening'));
            }
          }
        };

        source.start(startAt);
      } catch {
        // Ignore audio scheduling failure on unsupported environments
      }
    },
    []
  );

  const speakStandardSummary = useCallback((replyText: string) => {
    if (!standardSpeakRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    const clean = stripMarkdownForSpeech(replyText);
    if (!clean) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.rate = 1.04;
      utterance.onstart = () => {
        setStatus('speaking');
        outputLevelRef.current = 0.55;
      };
      utterance.onend = () => {
        outputLevelRef.current = 0;
        if (viewModeRef.current !== 'closed' && modeRef.current === 'standard') {
          setStatus('listening');
        }
      };
      utterance.onerror = () => {
        outputLevelRef.current = 0;
      };
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors
    }
  }, []);

  // Standard Voice fallback dictation (Web Speech API -> existing Prompt 3/4 text orchestration)
  const triggerStandardDictation = useCallback(() => {
    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) {
      setMicPermissionError(
        'Your browser does not support Web Speech dictation. You can still type directly in Manager Home.'
      );
      setStatus('error');
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    let finalText = '';

    recognition.onstart = () => {
      setMicPermissionError(null);
      setStatus('listening');
      inputLevelRef.current = 0.35;
      resetSilenceTimer();
    };

    recognition.onresult = (event) => {
      resetSilenceTimer();
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res[0]?.transcript || '';
        if (res.isFinal) {
          finalText += `${transcript} `;
        } else {
          interim += transcript;
        }
      }
      const preview = `${finalText}${interim}`.trim();
      setStandardInterimTranscript(preview);
      inputLevelRef.current = preview ? 0.65 : 0.25;
    };

    recognition.onerror = (event) => {
      inputLevelRef.current = 0;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setMicPermissionError(
          'Microphone permission is blocked. Click the lock/mic icon in your browser address bar, allow Microphone access, and click Retry.'
        );
        setStatus('error');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setStatus('idle');
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      inputLevelRef.current = 0;
      const committed = finalText.trim();
      setStandardInterimTranscript('');
      if (committed) {
        const capId = `std_usr_${Date.now().toString(36)}`;
        upsertCaption(capId, 'user', committed);
        setStatus('thinking');
        void onSendStandardMessage(committed).then((replyText) => {
          if (replyText) {
            upsertCaption(`std_ast_${Date.now().toString(36)}`, 'assistant', replyText);
            speakStandardSummary(replyText);
          } else if (viewModeRef.current !== 'closed') {
            setStatus('idle');
          }
        });
      } else if (viewModeRef.current !== 'closed') {
        setStatus('idle');
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setStatus('idle');
    }
  }, [onSendStandardMessage, resetSilenceTimer, speakStandardSummary, upsertCaption]);

  const activateStandardFallback = useCallback(
    (notice: string) => {
      teardownMediaAndSocket();
      setMicPermissionError(null);
      setMode('standard');
      setFallbackNotice(notice);
      setActingServiceLabel(null);
      setStatus('idle');
    },
    [teardownMediaAndSocket]
  );

  const startLiveSession = useCallback(
    async (overrideVoice?: VoicePresetId) => {
      // Ensure single active session cleanly before starting
      teardownMediaAndSocket();
      setMicPermissionError(null);
      setFallbackNotice(null);
      setActingServiceLabel(null);
      setIsMuted(false);
      setMode('live');
      setViewMode((prev) => (prev === 'closed' ? 'overlay' : prev));
      setStatus('connecting');

      const chosenVoice = overrideVoice ?? voicePreset;

      // 1. Request Microphone permission cleanly
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setMicPermissionError(
          'Microphone capture is unavailable in this browser context. Please allow microphone permissions or continue typing in Manager Home.'
        );
        setStatus('error');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        const errName = (err as { name?: string })?.name || '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setMicPermissionError(
            'Microphone access was blocked. Allow microphone permission in your browser toolbar, then click Retry.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setMicPermissionError(
            'No microphone was detected on this device. Connect a mic and click Retry, or switch to text mode.'
          );
        } else {
          setMicPermissionError(
            'Could not access your microphone right now. Check system audio permissions and try again.'
          );
        }
        setStatus('error');
        return;
      }

      mediaStreamRef.current = stream;

      // 2. Open WebSocket to server-side Gemini Live bridge (/api/live)
      const wsUrl = getLiveWebSocketUrl();
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        activateStandardFallback(
          'Live voice connection unavailable — switched to Standard Voice mode'
        );
        return;
      }

      wsRef.current = ws;
      let receivedReady = false;

      const setupMicAudioPipeline = () => {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const inputCtx = new AudioCtx({ sampleRate: LIVE_INPUT_SAMPLE_RATE });
          inputAudioCtxRef.current = inputCtx;
          if (inputCtx.state === 'suspended') {
            void inputCtx.resume().catch(() => {});
          }

          const source = inputCtx.createMediaStreamSource(stream);
          inputSourceRef.current = source;

          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          inputProcessorRef.current = processor;

          // Keep processor active without echoing user mic back through speakers
          const silentGain = inputCtx.createGain();
          silentGain.gain.value = 0;

          processor.onaudioprocess = (audioEvent) => {
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
            if (isMutedRef.current) {
              inputLevelRef.current = 0;
              return;
            }

            const floatInput = audioEvent.inputBuffer.getChannelData(0);
            const rms = computeRmsAmplitude(floatInput);
            inputLevelRef.current = Math.min(1, rms * 5.2);

            const hasSpeech = rms >= SPEECH_ACTIVITY_RMS_THRESHOLD;
            if (hasSpeech) {
              resetSilenceTimer();
            }

            const pcm16 = downsampleFloat32ToInt16Pcm(
              floatInput,
              inputCtx.sampleRate,
              LIVE_INPUT_SAMPLE_RATE
            );
            const base64 = int16ToBase64(pcm16);

            try {
              wsRef.current.send(
                JSON.stringify({
                  type: 'audio',
                  data: base64,
                  hasSpeech,
                })
              );
            } catch {
              // Ignore send error during close
            }
          };

          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(inputCtx.destination);
        } catch {
          activateStandardFallback(
            'Audio capture initialization failed — switched to Standard Voice mode'
          );
        }
      };

      ws.onopen = () => {
        const recentHistory = messagesRef.current
          .filter((m) => !m.error && m.content.trim().length > 0)
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.content }));

        const compactRoutines = routinesRef.current.slice(0, 12).map((r) => ({
          name: r.name,
          triggerPhrase: r.triggerPhrase,
          serviceIds: r.serviceIds,
          instructions: r.instructions,
        }));

        ws.send(
          JSON.stringify({
            type: 'start',
            voiceName: chosenVoice,
            activeServices: enabledServicesRef.current,
            workspaceConnected: workspaceConnectedRef.current,
            userDisplayName: userDisplayNameRef.current,
            recentHistory,
            savedRoutines: compactRoutines,
            sessionContextSummary: sessionContextSummaryRef.current || undefined,
            accessToken: accessTokenRef.current,
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const msgType = msg.type;
        if (msgType === 'ready') {
          receivedReady = true;
          setStatus('listening');
          setupMicAudioPipeline();
          resetSilenceTimer();
          onVoiceActivity?.('Live Voice Connected', `Voice: ${chosenVoice}`);
        } else if (msgType === 'audio' && typeof msg.data === 'string') {
          resetSilenceTimer();
          schedulePcm24kPlayback(msg.data);
        } else if (msgType === 'interrupted') {
          // Barge-in! Immediately silence queued AI audio and return to Listening
          stopAllOutputAudio();
          setActingServiceLabel(null);
          setStatus('listening');
          if (currentTurnRef.current) {
            onSyncVoiceTurn({
              turnKey: currentTurnRef.current.turnKey,
              isStreaming: false,
            });
            currentTurnRef.current = null;
          }
        } else if (msgType === 'input_transcript' && typeof msg.text === 'string') {
          resetSilenceTimer();
          // Start a fresh turn if the previous turn already had assistant output
          if (currentTurnRef.current?.hasAssistantStarted) {
            onSyncVoiceTurn({
              turnKey: currentTurnRef.current.turnKey,
              isStreaming: false,
            });
            currentTurnRef.current = null;
          }
          const turn = ensureCurrentTurn();
          turn.userTranscript = `${turn.userTranscript}${msg.text}`;
          upsertCaption(`cap_usr_${turn.turnKey}`, 'user', turn.userTranscript);
          onSyncVoiceTurn({
            turnKey: turn.turnKey,
            userText: turn.userTranscript.trim(),
          });
        } else if (msgType === 'output_transcript' && typeof msg.text === 'string') {
          resetSilenceTimer();
          const turn = ensureCurrentTurn();
          turn.hasAssistantStarted = true;
          turn.assistantTranscript = `${turn.assistantTranscript}${msg.text}`;
          upsertCaption(`cap_ast_${turn.turnKey}`, 'assistant', turn.assistantTranscript);
          onSyncVoiceTurn({
            turnKey: turn.turnKey,
            assistantText: turn.assistantTranscript.trim(),
            isStreaming: true,
          });
        } else if (msgType === 'tool_start' && msg.step && typeof msg.step === 'object') {
          resetSilenceTimer();
          const step = msg.step as OrchestrationStep;
          const turn = ensureCurrentTurn();
          turn.hasAssistantStarted = true;
          turn.activeToolIds.add(step.id);
          setActingServiceLabel(step.label.replace(/\.+$/, ''));
          setStatus('acting');

          upsertCaption(`cap_act_${step.id}`, 'action', step.label, {
            serviceId: step.serviceId,
            stepStatus: 'running',
          });
          onSyncVoiceTurn({
            turnKey: turn.turnKey,
            stepStart: step,
            isStreaming: true,
          });
        } else if (msgType === 'tool_done' && typeof msg.stepId === 'string') {
          resetSilenceTimer();
          const stepId = msg.stepId;
          const stepStatus = (msg.status as OrchestrationStepStatus) || 'completed';
          const detail = typeof msg.detail === 'string' ? msg.detail : undefined;
          const turn = ensureCurrentTurn();
          turn.activeToolIds.delete(stepId);
          if (turn.activeToolIds.size === 0) {
            setActingServiceLabel(null);
            setStatus(activeOutputSourcesRef.current.size > 0 ? 'speaking' : 'thinking');
          }

          upsertCaption(`cap_act_${stepId}`, 'action', detail || 'Action completed', {
            stepStatus,
            detail,
          });
          onSyncVoiceTurn({
            turnKey: turn.turnKey,
            stepDone: { stepId, status: stepStatus, detail },
          });
        } else if (msgType === 'action_card' && msg.card && typeof msg.card === 'object') {
          const card = msg.card as ManagerActionCard;
          const turn = ensureCurrentTurn();
          turn.hasAssistantStarted = true;
          onSyncVoiceTurn({
            turnKey: turn.turnKey,
            actionCard: card,
          });
          onRecordAction?.({
            serviceId: card.serviceId,
            actionLabel: card.title,
            status:
              card.status === 'done' || card.status === 'found'
                ? 'completed'
                : card.status === 'pending'
                  ? 'pending'
                  : card.status === 'error'
                    ? 'error'
                    : 'draft',
            detail: card.subtitle || `Prepared ${card.serviceId} card via Live Voice`,
            url: card.deepLinkUrl,
            source: 'voice',
            sessionId: activeSessionIdRef.current,
            sessionTitle: activeSessionTitleRef.current,
          });
        } else if (msgType === 'paused_service' && msg.notice && typeof msg.notice === 'object') {
          const notice = msg.notice as PausedServiceNotice;
          const turn = ensureCurrentTurn();
          turn.hasAssistantStarted = true;
          onSyncVoiceTurn({
            turnKey: turn.turnKey,
            pausedNotice: notice,
          });
          onRecordAction?.({
            serviceId: notice.serviceId,
            actionLabel: `${notice.serviceName} Paused`,
            status: 'paused',
            detail: notice.reason,
            source: 'voice',
            sessionId: activeSessionIdRef.current,
            sessionTitle: activeSessionTitleRef.current,
          });
        } else if (msgType === 'citations' && Array.isArray(msg.citations)) {
          const turn = ensureCurrentTurn();
          onSyncVoiceTurn({
            turnKey: turn.turnKey,
            citations: msg.citations as GroundingCitation[],
          });
        } else if (msgType === 'grounding_notice' && typeof msg.message === 'string') {
          const turn = ensureCurrentTurn();
          onSyncVoiceTurn({
            turnKey: turn.turnKey,
            groundingNotice: msg.message,
          });
        } else if (msgType === 'services_touched' && Array.isArray(msg.serviceIds)) {
          if (workspaceConnectedRef.current) {
            for (const svcId of msg.serviceIds as GoogleServiceId[]) {
              if (svcId !== 'maps' && svcId !== 'keep') {
                void refreshServiceSummary(svcId);
              }
            }
          }
        } else if (msgType === 'interaction_status') {
          if (msg.status === 'in_progress' && activeOutputSourcesRef.current.size === 0) {
            setStatus((prev) => (prev === 'acting' ? prev : 'thinking'));
          } else if (msg.status === 'idle' && activeOutputSourcesRef.current.size === 0) {
            setStatus((prev) => (prev === 'acting' ? prev : 'listening'));
          }
        } else if (msgType === 'turn_complete') {
          if (currentTurnRef.current) {
            onSyncVoiceTurn({
              turnKey: currentTurnRef.current.turnKey,
              isStreaming: false,
            });
            currentTurnRef.current = null;
          }
          if (activeOutputSourcesRef.current.size === 0) {
            setStatus((prev) => (prev === 'acting' ? prev : 'listening'));
          }
        } else if (msgType === 'timeout') {
          const timeoutMsg =
            typeof msg.message === 'string'
              ? msg.message
              : 'Live voice paused automatically after 2 minutes of silence.';
          setFallbackNotice(timeoutMsg);
          endSession(false);
        } else if (msgType === 'error') {
          const errMessage =
            typeof msg.message === 'string'
              ? msg.message
              : 'Live voice quota reached — switched to Standard Voice mode';
          const shouldFallback = Boolean(msg.fallbackToStandard);
          if (shouldFallback) {
            activateStandardFallback(errMessage);
          } else {
            teardownMediaAndSocket();
            setMicPermissionError(errMessage);
            setStatus('error');
          }
        }
      };

      ws.onerror = () => {
        if (!receivedReady && wsRef.current === ws) {
          activateStandardFallback(
            'Live voice temporarily unavailable — switched to Standard Voice mode'
          );
        }
      };

      ws.onclose = (ev) => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;
        if (!receivedReady && ev.code !== 1000) {
          activateStandardFallback(
            'Live voice quota reached — switched to Standard Voice mode'
          );
        } else if (statusRef.current !== 'idle' && modeRef.current === 'live') {
          endSession(false);
        }
      };
    },
    [
      activateStandardFallback,
      endSession,
      ensureCurrentTurn,
      onRecordAction,
      onSyncVoiceTurn,
      onVoiceActivity,
      refreshServiceSummary,
      resetSilenceTimer,
      schedulePcm24kPlayback,
      stopAllOutputAudio,
      teardownMediaAndSocket,
      upsertCaption,
      voicePreset,
    ]
  );

  // Sync mid-session service toggles, routines, or Workspace sign-in live to the active WS session
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || mode !== 'live') return;
    try {
      ws.send(
        JSON.stringify({
          type: 'context_update',
          activeServices: enabledServiceIds,
          workspaceConnected: isWorkspaceConnected,
          savedRoutines: routines.slice(0, 12).map((r) => ({
            name: r.name,
            triggerPhrase: r.triggerPhrase,
            serviceIds: r.serviceIds,
            instructions: r.instructions,
          })),
          sessionContextSummary: sessionContextSummary || undefined,
          accessToken,
        })
      );
    } catch {
      // Ignore send errors
    }
  }, [enabledServiceIds, isWorkspaceConnected, accessToken, mode, routines, sessionContextSummary]);

  // Clean up mic, audio contexts, timers, and WS on unmount
  useEffect(() => {
    return () => {
      teardownMediaAndSocket();
    };
  }, [teardownMediaAndSocket]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      if (nextMuted) {
        inputLevelRef.current = 0;
        if (recognitionRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            // Ignore
          }
        }
      }
      return nextMuted;
    });
  }, []);

  const setVoicePreset = useCallback(
    (nextVoice: VoicePresetId) => {
      setVoicePresetState(nextVoice);
      try {
        window.localStorage.setItem(VOICE_PRESET_STORAGE_KEY, nextVoice);
      } catch {
        // Ignore storage write errors
      }
      // If currently in an active Live session, smoothly reconnect with the new voice
      if (
        modeRef.current === 'live' &&
        viewModeRef.current !== 'closed' &&
        wsRef.current &&
        wsRef.current.readyState === WebSocket.OPEN
      ) {
        void startLiveSession(nextVoice);
      }
    },
    [startLiveSession]
  );

  const openOrToggleVoice = useCallback(() => {
    if (viewModeRef.current === 'mini') {
      setViewMode('overlay');
      return;
    }
    if (viewModeRef.current === 'overlay') {
      setViewMode('mini');
      return;
    }
    void startLiveSession();
  }, [startLiveSession]);

  const minimizeToMiniBar = useCallback(() => {
    setViewMode('mini');
  }, []);

  const expandToOverlay = useCallback(() => {
    setViewMode('overlay');
  }, []);

  const isSessionOpen = viewMode !== 'closed';
  const isLiveActive =
    isSessionOpen &&
    status !== 'idle' &&
    status !== 'error';

  return {
    viewMode,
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
    isSessionOpen,
    isLiveActive,
    inputLevelRef,
    outputLevelRef,
    startLiveSession,
    openOrToggleVoice,
    endSession,
    minimizeToMiniBar,
    expandToOverlay,
    toggleMute,
    setCaptionsEnabled,
    setVoicePreset,
    setStandardSpeakReplies,
    triggerStandardDictation,
    activateStandardFallback,
    dismissFallbackNotice: () => setFallbackNotice(null),
  };
}
