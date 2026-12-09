import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  KeyRound,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Send,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { GEMINI_LIVE_MODEL } from '../domain/aiConfig';
import { getLanguageInfo } from '../domain/languages';
import type {
  CefrLevel,
  LanguageCode,
  LessonRoleplayPrompt,
  LiveTeacherMode,
} from '../domain/types';
import {
  connectLiveTeacher,
  type LiveTeacherConnection,
} from '../services/geminiLiveClient';
import {
  PcmStreamPlayer,
  downsampleTo16kHz,
  float32ToPcm16Base64,
} from '../services/pcmAudio';
import { buildLiveTeacherSystemInstruction } from '../services/prompts';

export interface TranscriptMessage {
  id: string;
  role: 'teacher' | 'learner';
  text: string;
  streaming?: boolean;
}

export interface LiveTeacherRoomProps {
  geminiApiKey: string | null;
  ttsVoice: string;
  isOnline: boolean;
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  mode: LiveTeacherMode;
  onModeChange?: (mode: LiveTeacherMode) => void;
  topic?: string;
  vocabTerms?: string[];
  roleplayPrompt?: LessonRoleplayPrompt;
}

function appendOrUpdateTranscript(
  prev: TranscriptMessage[],
  role: 'teacher' | 'learner',
  chunk: string,
  finished: boolean
): TranscriptMessage[] {
  const last = prev[prev.length - 1];
  if (last && last.role === role && last.streaming) {
    const updated = [...prev];
    updated[prev.length - 1] = {
      ...last,
      text: `${last.text}${chunk}`,
      streaming: !finished,
    };
    return updated;
  }
  return [
    ...prev,
    {
      id: `${role}-${prev.length}-${Date.now()}`,
      role,
      text: chunk,
      streaming: !finished,
    },
  ];
}

export function LiveTeacherRoom({
  geminiApiKey,
  ttsVoice,
  isOnline,
  nativeLanguage,
  targetLanguage,
  level,
  mode,
  onModeChange,
  topic,
  vocabTerms,
  roleplayPrompt,
}: LiveTeacherRoomProps) {
  const nativeInfo = getLanguageInfo(nativeLanguage);
  const targetInfo = getLanguageInfo(targetLanguage);

  const [status, setStatus] = useState<
    'idle' | 'connecting' | 'connected' | 'error' | 'closed'
  >('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);
  const [textInput, setTextInput] = useState('');
  const [micActive, setMicActive] = useState(false);
  const [micWarning, setMicWarning] = useState<string | null>(null);

  const connectionRef = useRef<LiveTeacherConnection | null>(null);
  const playerRef = useRef<PcmStreamPlayer | null>(null);
  const captureRef = useRef<{
    stream: MediaStream;
    context: AudioContext;
    processor: ScriptProcessorNode;
    source: MediaStreamAudioSourceNode;
  } | null>(null);

  const canCaptureMic =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  function stopMicCapture() {
    const cap = captureRef.current;
    if (cap) {
      try {
        cap.processor.disconnect();
        cap.source.disconnect();
        cap.stream.getTracks().forEach((t) => t.stop());
        void cap.context.close();
      } catch {
        // Ignore teardown errors
      }
      captureRef.current = null;
      connectionRef.current?.endAudioStream();
    }
    setMicActive(false);
  }

  function disconnectSession() {
    stopMicCapture();
    connectionRef.current?.close();
    connectionRef.current = null;
    if (playerRef.current) {
      void playerRef.current.close();
      playerRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      disconnectSession();
    };
  }, []);

  async function handleStartSession() {
    if (!geminiApiKey || !isOnline) return;
    disconnectSession();
    setTranscript([]);
    setErrorMessage(null);
    setMicWarning(
      canCaptureMic
        ? null
        : 'Microphone capture requires HTTPS (localhost or Tailscale Serve). You can still type below and hear your teacher speak!'
    );
    setStatus('connecting');

    try {
      if (typeof window !== 'undefined' && 'AudioContext' in window) {
        try {
          playerRef.current = new PcmStreamPlayer(24_000);
        } catch {
          playerRef.current = null;
        }
      }

      const systemInstruction = buildLiveTeacherSystemInstruction({
        nativeLanguage,
        targetLanguage,
        level,
        mode,
        topic,
        vocabTerms,
        roleplayPrompt,
      });

      const conn = await connectLiveTeacher(
        {
          apiKey: geminiApiKey,
          systemInstruction,
          voiceName: ttsVoice,
        },
        {
          onOpen: () => {
            setStatus('connected');
          },
          onAudioChunk: (chunk) => {
            playerRef.current?.enqueuePcm16Base64(chunk);
          },
          onInputTranscript: (text, finished) => {
            setTranscript((prev) =>
              appendOrUpdateTranscript(prev, 'learner', text, finished)
            );
          },
          onOutputTranscript: (text, finished) => {
            setTranscript((prev) =>
              appendOrUpdateTranscript(prev, 'teacher', text, finished)
            );
          },
          onInterrupted: () => {
            playerRef.current?.interrupt();
          },
          onTurnComplete: () => {
            setTranscript((prev) =>
              prev.map((m) => (m.streaming ? { ...m, streaming: false } : m))
            );
          },
          onError: (msg) => {
            setStatus('error');
            setErrorMessage(msg);
          },
          onClose: () => {
            setStatus((cur) => (cur === 'error' ? 'error' : 'closed'));
            stopMicCapture();
          },
        }
      );

      connectionRef.current = conn;
      setStatus((cur) => (cur === 'connecting' ? 'connected' : cur));
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not start live teacher.'
      );
    }
  }

  async function handleToggleMic() {
    if (micActive) {
      stopMicCapture();
      return;
    }
    if (!canCaptureMic) {
      setMicWarning(
        'Microphone capture requires HTTPS (localhost or Tailscale Serve). Use the text box below to reply.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const context = new AudioCtx();
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (event) => {
        const channel = event.inputBuffer.getChannelData(0);
        const downsampled = downsampleTo16kHz(channel, context.sampleRate);
        const pcmB64 = float32ToPcm16Base64(downsampled);
        connectionRef.current?.sendAudioChunk(pcmB64);
      };

      source.connect(processor);
      processor.connect(context.destination);
      captureRef.current = { stream, context, processor, source };
      setMicWarning(null);
      setMicActive(true);
    } catch (err) {
      setMicWarning(
        err instanceof Error
          ? `Microphone permission denied or unavailable (${err.message}). Type below instead!`
          : 'Microphone unavailable. Use text input below to talk to your teacher.'
      );
    }
  }

  function handleSendText(text: string) {
    const clean = text.trim();
    if (!clean || !connectionRef.current) return;
    connectionRef.current.sendText(clean);
    setTranscript((prev) => [
      ...prev,
      {
        id: `learner-typed-${Date.now()}-${prev.length}`,
        role: 'learner',
        text: clean,
      },
    ]);
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (!textInput.trim()) return;
    handleSendText(textInput);
    setTextInput('');
  }

  if (!geminiApiKey) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-3">
        <div className="flex items-center gap-2 font-semibold text-amber-900">
          <KeyRound className="w-5 h-5" />
          <span>Gemini API key required for Live AI Voice Teacher</span>
        </div>
        <p className="text-sm text-amber-800">
          The Live AI Teacher uses <code>{GEMINI_LIVE_MODEL}</code> (Free Tier).
          Add a Gemini API key in Settings — even if you use OpenRouter for
          text lessons.
        </p>
        <Link
          to="/settings"
          className="inline-flex items-center rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
        >
          Open Settings
        </Link>
      </div>
    );
  }

  if (!isOnline) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-2">
        <div className="flex items-center gap-2 font-semibold text-amber-900">
          <WifiOff className="w-5 h-5" />
          <span>Connect to the internet for Live AI Teacher</span>
        </div>
        <p className="text-sm text-amber-800">
          Real-time voice conversation needs an internet connection. Offline
          reviews and Stage 1–2 notes work anytime offline.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Volume2 className="w-4 h-4 text-indigo-600" />
            <span>
              Live {targetInfo.name} AI Teacher · {level}
            </span>
          </div>
          {roleplayPrompt ? (
            <p className="text-xs text-slate-600 mt-0.5">
              <strong>Scenario:</strong> {roleplayPrompt.scenario} (You:{' '}
              {roleplayPrompt.learnerGoal})
            </p>
          ) : topic ? (
            <p className="text-xs text-slate-600 mt-0.5">Topic: {topic}</p>
          ) : null}
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
          {GEMINI_LIVE_MODEL}
        </span>
      </div>

      {/* Mode toggle */}
      <div className="grid sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          aria-pressed={mode === 'coach'}
          disabled={status === 'connecting' || status === 'connected'}
          onClick={() => onModeChange?.('coach')}
          className={`rounded-xl border p-3 text-left transition disabled:opacity-60 ${
            mode === 'coach'
              ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="text-sm font-semibold text-slate-900">
            Guided Bilingual Coach
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            Speaks {targetInfo.name}, gently recasts mistakes, and explains in{' '}
            {nativeInfo.name} when asked.
          </div>
        </button>

        <button
          type="button"
          aria-pressed={mode === 'immersion'}
          disabled={status === 'connecting' || status === 'connected'}
          onClick={() => onModeChange?.('immersion')}
          className={`rounded-xl border p-3 text-left transition disabled:opacity-60 ${
            mode === 'immersion'
              ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="text-sm font-semibold text-slate-900">
            Full Immersion Roleplay
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            100% {targetInfo.name} conversation tailored to your {level}{' '}
            level.
          </div>
        </button>
      </div>

      {status === 'idle' || status === 'closed' || status === 'error' ? (
        <div className="space-y-3">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-800 flex items-center justify-between gap-2"
            >
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleStartSession()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {status === 'error' || status === 'closed' ? (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>Reconnect Live Teacher</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>Start Live Teacher</span>
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {micWarning && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{micWarning}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleMic()}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                micActive
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {micActive ? (
                <>
                  <MicOff className="w-4 h-4" />
                  <span>Stop Mic</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>Speak with Mic</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                disconnectSession();
                setStatus('closed');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Call</span>
            </button>

            <span className="text-xs text-slate-500 ml-auto">
              {status === 'connecting' ? 'Connecting...' : 'Live'}
            </span>
          </div>

          {/* Quick pedagogy prompts */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleSendText('Please repeat that more slowly.')}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Repeat slower
            </button>
            {mode === 'coach' && (
              <button
                type="button"
                onClick={() =>
                  handleSendText(`Please explain that briefly in ${nativeInfo.name}.`)
                }
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Explain in {nativeInfo.name}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSendText('Please give me a hint on how to reply.')}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Give me a hint
            </button>
          </div>

          {/* Transcript */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 max-h-72 overflow-y-auto space-y-2">
            {transcript.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                Your live conversation transcript will appear here. Say hello or
                type a message below!
              </p>
            ) : (
              transcript.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === 'learner' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                      msg.role === 'learner'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-900'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Text hybrid fallback / silent reply */}
          <form onSubmit={handleFormSubmit} className="flex gap-2">
            <input
              type="text"
              aria-label="Reply to teacher"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={`Type in ${targetInfo.name}${mode === 'coach' ? ` or ${nativeInfo.name}` : ''}...`}
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={!textInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
