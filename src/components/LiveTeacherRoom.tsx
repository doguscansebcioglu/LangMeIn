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
import { useApp } from '../context/AppContext';
import {
  addTeacherNote,
  saveLiveVocabItem,
  upsertGrammarProgress,
} from '../db/repository';
import { GEMINI_LIVE_MODEL } from '../domain/aiConfig';
import { getCefrSpeechProfile } from '../content/curriculumRegistry';
import { getLanguageInfo } from '../domain/languages';
import type {
  CefrLevel,
  GrammarUnit,
  GrammarUnitStatus,
  LanguageCode,
  LessonRoleplayPrompt,
  LiveTeacherMode,
  TeacherNote,
  TeacherNoteCategory,
  WhiteboardCard,
} from '../domain/types';
import {
  connectLiveTeacher,
  type LiveTeacherConnection,
  type LiveToolCallRequest,
} from '../services/geminiLiveClient';
import {
  PcmStreamPlayer,
  computeRmsLevel,
  downsampleTo16kHz,
  float32ToPcm16Base64,
} from '../services/pcmAudio';
import {
  buildLiveTeacherOpeningTurn,
  buildLiveTeacherSystemInstruction,
} from '../services/prompts';
import {
  TeacherWhiteboard,
  type SavedVocabBadge,
} from './TeacherWhiteboard';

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
  courseId?: string;
  topic?: string;
  vocabTerms?: string[];
  roleplayPrompt?: LessonRoleplayPrompt;
  activeGrammarUnit?: GrammarUnit | null;
  upcomingUnits?: readonly GrammarUnit[];
  deferredUnits?: ReadonlyArray<{ unitId: string; title: string; reason?: string }>;
  teacherNotes?: readonly TeacherNote[];
  onCurriculumDataChanged?: () => void;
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

export function shouldGateMicAudio(
  player: { isOutputActive(tailMs?: number): boolean } | null | undefined,
  echoShieldEnabled: boolean
): boolean {
  if (!echoShieldEnabled || !player) return false;
  return player.isOutputActive(300);
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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
  courseId,
  topic,
  vocabTerms,
  roleplayPrompt,
  activeGrammarUnit,
  upcomingUnits,
  deferredUnits,
  teacherNotes,
  onCurriculumDataChanged,
}: LiveTeacherRoomProps) {
  const { db, speakLessonAudio } = useApp();
  const nativeInfo = getLanguageInfo(nativeLanguage);
  const targetInfo = getLanguageInfo(targetLanguage);
  const speechProfile = getCefrSpeechProfile(level);

  const [status, setStatus] = useState<
    'idle' | 'connecting' | 'connected' | 'error' | 'closed'
  >('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);
  const [whiteboardCards, setWhiteboardCards] = useState<WhiteboardCard[]>([]);
  const [savedVocabBadges, setSavedVocabBadges] = useState<SavedVocabBadge[]>([]);
  const [unitStatusNotice, setUnitStatusNotice] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [micActive, setMicActive] = useState(false);
  const [micSignalDetected, setMicSignalDetected] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [echoShieldEnabled, setEchoShieldEnabled] = useState(true);
  const [micMode, setMicMode] = useState<'continuous' | 'push_to_talk'>(
    'continuous'
  );
  const [pttPressed, setPttPressed] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micWarning, setMicWarning] = useState<string | null>(null);

  const echoShieldRef = useRef(echoShieldEnabled);
  echoShieldRef.current = echoShieldEnabled;
  const micModeRef = useRef(micMode);
  micModeRef.current = micMode;
  const pttPressedRef = useRef(pttPressed);
  pttPressedRef.current = pttPressed;
  const userEndedRef = useRef(false);
  const wasConnectedRef = useRef(false);
  const autoReconnectUsedRef = useRef(false);
  const transcriptRef = useRef<TranscriptMessage[]>([]);
  transcriptRef.current = transcript;

  const connectionRef = useRef<LiveTeacherConnection | null>(null);
  const playerRef = useRef<PcmStreamPlayer | null>(null);
  const captureRef = useRef<{
    stream: MediaStream;
    context: AudioContext;
    processor: ScriptProcessorNode;
    source: MediaStreamAudioSourceNode;
    muteGain: GainNode;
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
        cap.muteGain.disconnect();
        cap.stream.getTracks().forEach((t) => t.stop());
        void cap.context.close();
      } catch {
        // Ignore teardown errors
      }
      captureRef.current = null;
      connectionRef.current?.endAudioStream();
    }
    setMicActive(false);
    setMicSignalDetected(false);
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
      userEndedRef.current = true;
      disconnectSession();
    };
  }, []);

  useEffect(() => {
    if (status !== 'connected') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  async function handleLiveToolCall(
    call: LiveToolCallRequest
  ): Promise<Record<string, unknown>> {
    const args = call.args;
    if (call.name === 'show_whiteboard_card') {
      const title = String(args.title ?? 'Grammar Note').trim();
      const explanation = String(args.explanation ?? '').trim();
      const correctExample = String(args.correctExample ?? '').trim();
      const incorrectExample = args.incorrectExample
        ? String(args.incorrectExample).trim()
        : undefined;
      if (title && correctExample) {
        setWhiteboardCards((prev) => [
          {
            id: `wb-${call.id}-${Date.now()}`,
            title,
            explanation,
            correctExample,
            ...(incorrectExample ? { incorrectExample } : {}),
            createdAt: Date.now(),
          },
          ...prev,
        ]);
      }
      return { ok: true, displayed: true };
    }

    if (call.name === 'update_grammar_status' && courseId) {
      const unitId = String(args.unitId ?? activeGrammarUnit?.id ?? '').trim();
      const rawStatus = String(args.status ?? 'in_progress').trim();
      const validStatuses: GrammarUnitStatus[] = [
        'in_progress',
        'mastered',
        'deferred',
      ];
      const nextStatus: GrammarUnitStatus = validStatuses.includes(
        rawStatus as GrammarUnitStatus
      )
        ? (rawStatus as GrammarUnitStatus)
        : 'in_progress';
      const reason = args.reason ? String(args.reason).trim() : undefined;
      if (unitId) {
        await upsertGrammarProgress(db, {
          courseId,
          unitId,
          level,
          status: nextStatus,
          reason,
        });
        setUnitStatusNotice(
          nextStatus === 'mastered'
            ? `Unit marked mastered: ${unitId}`
            : nextStatus === 'deferred'
              ? `Saved to revisit later (${unitId})`
              : `Practicing ${unitId}`
        );
        onCurriculumDataChanged?.();
      }
      return { ok: true, unitId, status: nextStatus };
    }

    if (call.name === 'record_teacher_note' && courseId) {
      const rawCat = String(args.category ?? 'session_summary').trim();
      const validCategories: TeacherNoteCategory[] = [
        'mistake',
        'strength',
        'preference',
        'session_summary',
      ];
      const category: TeacherNoteCategory = validCategories.includes(
        rawCat as TeacherNoteCategory
      )
        ? (rawCat as TeacherNoteCategory)
        : 'session_summary';
      const note = String(args.note ?? '').trim();
      const unitId = args.unitId ? String(args.unitId).trim() : undefined;
      if (note) {
        await addTeacherNote(db, {
          courseId,
          category,
          content: note,
          unitId,
        });
        onCurriculumDataChanged?.();
      }
      return { ok: true, saved: true };
    }

    if (call.name === 'save_vocab_to_review' && courseId) {
      const term = String(args.term ?? '').trim();
      const translation = String(args.translation ?? '').trim();
      const example = String(args.example ?? term).trim();
      if (term && translation) {
        const saved = await saveLiveVocabItem(db, courseId, {
          term,
          translation,
          example,
        });
        setSavedVocabBadges((prev) => [
          { id: saved.id, term: saved.term, translation: saved.translation },
          ...prev,
        ]);
        onCurriculumDataChanged?.();
      }
      return { ok: true, addedToReview: true };
    }

    return { ok: true };
  }

  async function handleStartSession(preserveHistory = false) {
    if (!geminiApiKey || !isOnline) return;
    disconnectSession();
    userEndedRef.current = false;
    if (!preserveHistory) {
      autoReconnectUsedRef.current = false;
      wasConnectedRef.current = false;
      setTranscript([]);
      setWhiteboardCards([]);
      setSavedVocabBadges([]);
      setUnitStatusNotice(null);
      setElapsedSeconds(0);
    }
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
          const player = new PcmStreamPlayer(24_000);
          playerRef.current = player;
          void player.unlock();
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
        activeGrammarUnit,
        upcomingUnits,
        deferredUnits,
        teacherNotes,
      });

      const conn = await connectLiveTeacher(
        {
          apiKey: geminiApiKey,
          systemInstruction,
          voiceName: ttsVoice,
          enableTools: true,
        },
        {
          onOpen: () => {
            wasConnectedRef.current = true;
            setStatus('connected');
          },
          onAudioChunk: (chunk) => {
            setAiSpeaking(true);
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
            setAiSpeaking(false);
            playerRef.current?.interrupt();
          },
          onTurnComplete: () => {
            setAiSpeaking(false);
            setTranscript((prev) =>
              prev.map((m) => (m.streaming ? { ...m, streaming: false } : m))
            );
          },
          onToolCall: handleLiveToolCall,
          onError: (msg) => {
            setAiSpeaking(false);
            setStatus('error');
            setErrorMessage(msg);
          },
          onClose: (reason) => {
            setAiSpeaking(false);
            stopMicCapture();
            if (
              !userEndedRef.current &&
              wasConnectedRef.current &&
              !autoReconnectUsedRef.current
            ) {
              autoReconnectUsedRef.current = true;
              setErrorMessage('Connection dropped — reconnecting...');
              void handleStartSession(true);
              return;
            }
            if (reason && reason.trim()) {
              setErrorMessage((cur) => cur ?? `Session closed: ${reason.trim()}`);
            }
            setStatus((cur) => (cur === 'error' ? 'error' : 'closed'));
          },
        }
      );

      connectionRef.current = conn;
      wasConnectedRef.current = true;
      setStatus((cur) => (cur === 'connecting' ? 'connected' : cur));

      const recentLines = preserveHistory
        ? transcriptRef.current
            .slice(-6)
            .map((m) => `${m.role === 'teacher' ? 'Teacher' : 'Learner'}: ${m.text}`)
            .join(' | ')
        : '';
      conn.sendClientTurn?.(
        recentLines
          ? `Our connection briefly dropped. Continue smoothly from where we left off without re-introducing yourself. Recent turns: ${recentLines}`
          : buildLiveTeacherOpeningTurn({
              mode,
              level,
              nativeLanguage,
              targetLanguage,
            })
      );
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

    let captureContext: AudioContext | null = null;
    try {
      void playerRef.current?.unlock();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      captureContext = new AudioCtx();
      void captureContext.resume();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      await captureContext.resume();

      const source = captureContext.createMediaStreamSource(stream);
      const processor = captureContext.createScriptProcessor(4096, 1, 1);
      const muteGain = captureContext.createGain();
      muteGain.gain.value = 0;

      const inputSampleRate = captureContext.sampleRate;
      processor.onaudioprocess = (event) => {
        if (micModeRef.current === 'push_to_talk' && !pttPressedRef.current) {
          return;
        }
        if (shouldGateMicAudio(playerRef.current, echoShieldRef.current)) {
          return;
        }
        const channel = event.inputBuffer.getChannelData(0);
        const rms = computeRmsLevel(channel);
        if (rms > 0.008) {
          setMicSignalDetected(true);
        }
        const downsampled = downsampleTo16kHz(channel, inputSampleRate);
        const pcmB64 = float32ToPcm16Base64(downsampled);
        connectionRef.current?.sendAudioChunk(pcmB64);
      };

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(captureContext.destination);
      captureRef.current = {
        stream,
        context: captureContext,
        processor,
        source,
        muteGain,
      };
      setMicWarning(null);
      setMicActive(true);
    } catch (err) {
      if (captureContext && captureContext.state !== 'closed') {
        void captureContext.close();
      }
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
    void playerRef.current?.unlock();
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

  async function handlePaceAdjustment(direction: 'simpler' | 'harder') {
    if (!connectionRef.current) return;
    if (direction === 'simpler') {
      handleSendText(
        `Please slow down your speaking speed, use shorter basic sentences suited for ${level}, and use simpler words.`
      );
      if (courseId) {
        await addTeacherNote(db, {
          courseId,
          category: 'preference',
          content: `Learner prefers slower, simpler ${level} sentences.`,
          unitId: activeGrammarUnit?.id,
        });
        onCurriculumDataChanged?.();
      }
      return;
    }

    handleSendText(
      `You can speak at a natural pace and challenge me with slightly richer vocabulary.`
    );
    if (courseId) {
      await addTeacherNote(db, {
        courseId,
        category: 'preference',
        content: `Learner feels comfortable with faster, more challenging phrasing at ${level}.`,
        unitId: activeGrammarUnit?.id,
      });
      onCurriculumDataChanged?.();
    }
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
          reviews, Cheat Sheets, and Study Guides work anytime offline.
        </p>
      </div>
    );
  }

  const showWhiteboardColumn =
    Boolean(activeGrammarUnit) ||
    whiteboardCards.length > 0 ||
    savedVocabBadges.length > 0;

  return (
    <div
      className={
        showWhiteboardColumn
          ? 'grid lg:grid-cols-5 gap-4 items-start'
          : 'space-y-4'
      }
    >
      {/* Conversation Column */}
      <div
        className={`bg-white rounded-2xl border border-slate-200 p-5 space-y-4 ${
          showWhiteboardColumn ? 'lg:col-span-3' : ''
        }`}
      >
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
            ) : activeGrammarUnit ? (
              <p className="text-xs text-indigo-700 mt-0.5 font-medium">
                Active Goal: {activeGrammarUnit.title}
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
              {speechProfile.nativeLanguageSharePct}% {nativeInfo.name} /{' '}
              {speechProfile.targetLanguageSharePct}% {targetInfo.name} for{' '}
              {level} — explains clearly in {nativeInfo.name} and drills{' '}
              {targetInfo.name}.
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

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleStartSession(transcript.length > 0)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                {status === 'error' || status === 'closed' ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>
                      {transcript.length > 0
                        ? 'Resume Live Teacher'
                        : 'Reconnect Live Teacher'}
                    </span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Start Live Teacher</span>
                  </>
                )}
              </button>
              {transcript.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleStartSession(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Fresh Start
                </button>
              )}
            </div>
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

              {micActive && micMode === 'push_to_talk' && (
                <button
                  type="button"
                  onPointerDown={() => setPttPressed(true)}
                  onPointerUp={() => {
                    setPttPressed(false);
                    connectionRef.current?.endAudioStream();
                  }}
                  onPointerLeave={() => {
                    if (pttPressed) {
                      setPttPressed(false);
                      connectionRef.current?.endAudioStream();
                    }
                  }}
                  onPointerCancel={() => setPttPressed(false)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold select-none transition ${
                    pttPressed
                      ? 'bg-indigo-700 text-white ring-2 ring-indigo-300'
                      : 'border border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                  <span>{pttPressed ? 'Transmitting...' : 'Hold to Speak'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  userEndedRef.current = true;
                  disconnectSession();
                  setStatus('closed');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <PhoneOff className="w-4 h-4" />
                <span>End Call</span>
              </button>

              {aiSpeaking && (
                <button
                  type="button"
                  onClick={() => {
                    playerRef.current?.interrupt();
                    setAiSpeaking(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <span>Interrupt Teacher</span>
                </button>
              )}

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={echoShieldEnabled}
                  onChange={(e) => setEchoShieldEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Mute mic while teacher speaks</span>
              </label>

              <button
                type="button"
                onClick={() =>
                  setMicMode((m) =>
                    m === 'continuous' ? 'push_to_talk' : 'continuous'
                  )
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                {micMode === 'continuous'
                  ? 'Mode: Hands-Free'
                  : 'Mode: Push-to-Talk'}
              </button>

              <span className="text-xs text-slate-500 ml-auto flex items-center gap-2">
                {micActive && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      aiSpeaking && echoShieldEnabled
                        ? 'bg-amber-100 text-amber-800'
                        : micSignalDetected
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {aiSpeaking && echoShieldEnabled
                      ? 'Mic paused (teacher speaking)'
                      : micMode === 'push_to_talk' && !pttPressed
                        ? 'Hold to talk ready'
                        : micSignalDetected
                          ? 'Mic streaming'
                          : 'Mic listening...'}
                  </span>
                )}
                {aiSpeaking && (
                  <span className="rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5 text-[11px] font-medium">
                    Teacher speaking
                  </span>
                )}
                <span>
                  {status === 'connecting'
                    ? 'Connecting...'
                    : `Live · ${formatDuration(elapsedSeconds)}`}
                </span>
              </span>
            </div>

            {/* Quick pedagogy & pace controls */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void handlePaceAdjustment('simpler')}
                className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
              >
                Simpler &amp; Slower
              </button>
              <button
                type="button"
                onClick={() => void handlePaceAdjustment('harder')}
                className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
              >
                More Challenging
              </button>
              {mode === 'coach' && (
                <button
                  type="button"
                  onClick={() =>
                    handleSendText(
                      `Please explain that briefly in ${nativeInfo.name}.`
                    )
                  }
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Explain in {nativeInfo.name}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  handleSendText('Let us revisit this topic later and switch to an easier step.')
                }
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Revisit later
              </button>
            </div>

            {/* Transcript */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 max-h-72 overflow-y-auto space-y-2">
              {transcript.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  Your live conversation transcript will appear here. Say hello
                  or type a message below!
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

            {/* Text hybrid fallback */}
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

      {/* Side-by-side Teacher Whiteboard Card */}
      {showWhiteboardColumn && (
        <TeacherWhiteboard
          activeGrammarUnit={activeGrammarUnit}
          unitStatusNotice={unitStatusNotice}
          whiteboardCards={whiteboardCards}
          savedVocabBadges={savedVocabBadges}
          onSpeakExample={(phrase) =>
            void speakLessonAudio(phrase, targetLanguage, 0.95)
          }
        />
      )}
    </div>
  );
}
