import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Send, Volume2 } from 'lucide-react';
import { DailyLog, WorkoutExercise } from '../types/fitness';

interface LiveCoachViewProps {
  dailyLog: DailyLog;
  dayExercises: WorkoutExercise[];
  calorieGoal: number;
  stepGoal: number;
}

interface TranscriptEntry {
  id: string;
  role: 'user' | 'coach';
  text: string;
}

const VOICE_OPTIONS = [
  { id: 'Zephyr', label: 'Zephyr · Naturalny' },
  { id: 'Puck', label: 'Puck · Energiczny' },
  { id: 'Kore', label: 'Kore · Spokojny' },
  { id: 'Fenrir', label: 'Fenrir · Głęboki' },
] as const;

const QUICK_PROMPTS = [
  'Oceń mój dzisiejszy plan treningowy',
  'Jakie przerwy między seriami polecasz?',
  'Zaproponuj krótką rozgrzewkę przed treningiem',
];

function float32ToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export const LiveCoachView: React.FC<LiveCoachViewProps> = ({
  dailyLog,
  dayExercises,
  calorieGoal,
  stepGoal,
}) => {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [muted, setMuted] = useState(false);
  const [voiceName, setVoiceName] = useState<string>('Zephyr');
  const [micLevel, setMicLevel] = useState(0);
  const [coachSpeaking, setCoachSpeaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const mutedRef = useRef<boolean>(false);
  const readyRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const stopPlaybackQueue = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setCoachSpeaking(false);
  }, []);

  const disconnect = useCallback(() => {
    readyRef.current = false;
    stopPlaybackQueue();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setMicLevel(0);
    setStatus('idle');
    setCoachSpeaking(false);
  }, [stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  const appendTranscript = useCallback((role: 'user' | 'coach', chunk: string) => {
    if (!chunk.trim()) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [...prev.slice(0, -1), { ...last, text: last.text + chunk }];
      }
      return [...prev.slice(-24), { id: `${Date.now()}_${Math.random()}`, role, text: chunk }];
    });
  }, []);

  const schedulePcmPlayback = useCallback((base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;

    const samples = base64Pcm16ToFloat32(base64Pcm);
    if (samples.length === 0) return;

    const audioBuffer = outCtx.createBuffer(1, samples.length, 24000);
    audioBuffer.copyToChannel(samples, 0);

    const source = outCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outCtx.destination);

    const startTime = Math.max(outCtx.currentTime + 0.02, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setCoachSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setCoachSpeaking(false);
      }
    };
  }, []);

  const buildContextPayload = useCallback(
    () => ({
      planTitle: dailyLog.planTitle,
      calories: dailyLog.calories,
      calorieGoal,
      steps: dailyLog.steps,
      stepGoal,
      voiceName,
      exercises: dayExercises.map((ex) => ({
        name: ex.name,
        sets: ex.sets,
        reps: ex.reps,
        weightKg: ex.weightKg,
        completedSets: ex.completedSets,
      })),
    }),
    [dailyLog, calorieGoal, stepGoal, voiceName, dayExercises]
  );

  // Send mid-session context updates when workout plan changes while connected
  useEffect(() => {
    if (status === 'connected' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'context',
          context: buildContextPayload(),
        })
      );
    }
  }, [status, buildContextPayload]);

  const startSession = async () => {
    setErrorMsg(null);
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await inputCtx.resume();
      await outputCtx.resume();
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live-coach`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            context: buildContextPayload(),
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            data?: string;
            text?: string;
            message?: string;
          };
          if (msg.type === 'ready') {
            readyRef.current = true;
            setStatus('connected');
          } else if (msg.type === 'audio' && msg.data) {
            schedulePcmPlayback(msg.data);
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
          } else if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscript('user', msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscript('coach', msg.text);
          } else if (msg.type === 'error') {
            setErrorMsg(msg.message || 'Błąd połączenia z trenerem głosowym.');
            disconnect();
          } else if (msg.type === 'closed') {
            disconnect();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setErrorMsg('Nie udało się połączyć z usługą głosową Live API.');
        disconnect();
      };

      ws.onclose = () => {
        if (readyRef.current) {
          disconnect();
        }
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      // Silent gain node keeps ScriptProcessor ticking without echoing mic audio
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        const channelData = e.inputBuffer.getChannelData(0);
        if (mutedRef.current || !readyRef.current || ws.readyState !== WebSocket.OPEN) {
          setMicLevel(0);
          return;
        }
        let sum = 0;
        for (let i = 0; i < channelData.length; i++) {
          sum += channelData[i] * channelData[i];
        }
        const rms = Math.sqrt(sum / channelData.length);
        setMicLevel(Math.min(1, rms * 5.5));

        const base64 = float32ToPcm16Base64(channelData);
        ws.send(JSON.stringify({ type: 'audio', data: base64 }));
      };
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Wymagany jest dostęp do mikrofonu, aby rozmawiać na żywo z trenerem.'
          : err instanceof Error
          ? err.message
          : 'Nie udało się uruchomić sesji głosowej.';
      setErrorMsg(msg);
      disconnect();
    }
  };

  const sendTextPrompt = (text: string) => {
    const cleaned = text.trim();
    if (!cleaned || wsRef.current?.readyState !== WebSocket.OPEN || !readyRef.current) return;
    wsRef.current.send(JSON.stringify({ type: 'text', text: cleaned }));
    appendTranscript('user', cleaned);
    setTextInput('');
  };

  const orbScale = status === 'connected' ? 1 + micLevel * 0.22 + (coachSpeaking ? 0.08 : 0) : 1;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Rozmowa głosowa na żywo
        </p>
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#111113] dark:text-[#F5F5F7]">
          Trener AI
        </h1>
      </div>

      {/* Main Live Voice Card */}
      <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-6 flex flex-col items-center text-center space-y-6">
        {/* Voice selector */}
        <div className="w-full flex flex-wrap items-center justify-center gap-1.5">
          {VOICE_OPTIONS.map((v) => (
            <button
              key={v.id}
              type="button"
              disabled={status !== 'idle'}
              onClick={() => setVoiceName(v.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                voiceName === v.id
                  ? 'bg-[#111113] text-white dark:bg-white dark:text-[#111113]'
                  : 'bg-[#F5F5F7] dark:bg-[#2C2C2E] text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        {/* Acoustic Orb Trigger */}
        <div className="relative py-4 flex items-center justify-center">
          <div
            className={`absolute w-36 h-36 rounded-full transition-transform duration-150 ${
              status === 'connected'
                ? coachSpeaking
                  ? 'bg-[#FF2D55]/15 dark:bg-[#FF375F]/20'
                  : 'bg-emerald-500/15 dark:bg-emerald-400/20'
                : 'bg-black/[0.04] dark:bg-white/[0.05]'
            }`}
            style={{ transform: `scale(${orbScale.toFixed(3)})` }}
          />
          <button
            type="button"
            onClick={() => (status === 'idle' ? void startSession() : disconnect())}
            disabled={status === 'connecting'}
            aria-label={status === 'idle' ? 'Rozpocznij rozmowę głosową' : 'Zakończ rozmowę'}
            className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              status === 'connected'
                ? 'bg-[#FF2D55] text-white'
                : 'bg-[#111113] dark:bg-white text-white dark:text-[#111113]'
            }`}
          >
            {status === 'connected' ? (
              <PhoneOff className="w-8 h-8" />
            ) : (
              <Mic className="w-8 h-8" />
            )}
          </button>
        </div>

        <div className="space-y-1 max-w-sm">
          <p className="text-base font-semibold text-[#111113] dark:text-white">
            {status === 'idle' && 'Dotknij, aby porozmawiać z trenerem'}
            {status === 'connecting' && 'Łączenie z trenerem głosowym...'}
            {status === 'connected' &&
              (coachSpeaking
                ? 'Trener odpowiada...'
                : muted
                ? 'Mikrofon wyciszony'
                : 'Słucham — zapytaj o technikę, tempo lub plan')}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Trener zna Twój plan ({dayExercises.length} ćw.), spalone kalorie ({dailyLog.calories}{' '}
            kcal) i kroki ({dailyLog.steps.toLocaleString('pl-PL')}).
          </p>
        </div>

        {status === 'connected' && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                muted
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#111113] dark:text-white'
              }`}
            >
              {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {muted ? 'Włącz mikrofon' : 'Wycisz'}
            </button>

            <button
              type="button"
              onClick={stopPlaybackQueue}
              disabled={!coachSpeaking}
              className="min-h-[44px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#111113] dark:text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-40 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              Przerwij głos
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="w-full rounded-2xl bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-400 text-left">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Quick Prompts & Live Transcript */}
      <section className="rounded-3xl bg-white dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#111113] dark:text-white">
            Transkrypcja rozmowy
          </h2>
          {transcripts.length > 0 && (
            <button
              type="button"
              onClick={() => setTranscripts([])}
              className="text-xs font-medium text-zinc-500 hover:text-[#111113] dark:hover:text-white cursor-pointer"
            >
              Wyczyść
            </button>
          )}
        </div>

        {transcripts.length === 0 ? (
          <div className="space-y-3 py-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Po połączeniu możesz mówić swobodnie lub wysłać szybkie pytanie:
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={status !== 'connected'}
                  onClick={() => sendTextPrompt(q)}
                  className="px-3 py-2 rounded-xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-xs font-medium text-zinc-700 dark:text-zinc-300 disabled:opacity-45 hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-colors text-left cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {transcripts.map((item) => (
              <div
                key={item.id}
                className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    item.role === 'user'
                      ? 'bg-[#111113] text-white dark:bg-white dark:text-[#111113]'
                      : 'bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#111113] dark:text-[#F5F5F7]'
                  }`}
                >
                  {item.text}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Optional text message during active Live session */}
        {status === 'connected' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendTextPrompt(textInput);
            }}
            className="flex items-center gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]"
          >
            <input
              type="text"
              value={textInput}
              maxLength={400}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Wpisz wiadomość do trenera..."
              className="flex-1 min-h-[44px] px-4 rounded-2xl bg-[#F5F5F7] dark:bg-[#2C2C2E] text-sm text-[#111113] dark:text-white outline-none"
            />
            <button
              type="submit"
              aria-label="Wyślij wiadomość"
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] flex items-center justify-center cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </section>
    </div>
  );
};
