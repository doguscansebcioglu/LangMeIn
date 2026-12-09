import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  KeyRound,
  MessageSquare,
  Mic,
  MicOff,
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
import {
  getActiveApiKey,
  getProfileAiProvider,
  getProviderDisplayName,
} from '../domain/aiConfig';
import { getCefrSpeechProfile } from '../content/curriculumRegistry';
import { getLanguageInfo } from '../domain/languages';
import type {
  CefrLevel,
  GrammarUnit,
  LanguageCode,
  LiveTeacherMode,
  TeacherNote,
  WhiteboardCard,
} from '../domain/types';
import {
  isSpeechRecognitionSupported,
  startSpeechRecognition,
  type SpeechRecognitionHandle,
} from '../services/speech';
import { buildLiveTeacherOpeningTurn } from '../services/prompts';

import {
  TeacherWhiteboard,
  type SavedVocabBadge,
} from './TeacherWhiteboard';

interface TurnMessage {
  id: string;
  role: 'teacher' | 'learner';
  text: string;
}

export interface TurnCoachRoomProps {
  isOnline: boolean;
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  mode: LiveTeacherMode;
  onModeChange?: (mode: LiveTeacherMode) => void;
  courseId: string;
  topic?: string;
  activeGrammarUnit?: GrammarUnit | null;
  upcomingUnits?: readonly GrammarUnit[];
  deferredUnits?: ReadonlyArray<{ unitId: string; title: string; reason?: string }>;
  teacherNotes?: readonly TeacherNote[];
  onCurriculumDataChanged?: () => void;
}

export function TurnCoachRoom({
  isOnline,
  nativeLanguage,
  targetLanguage,
  level,
  mode,
  onModeChange,
  courseId,
  topic,
  activeGrammarUnit,
  upcomingUnits,
  deferredUnits,
  teacherNotes,
  onCurriculumDataChanged,
}: TurnCoachRoomProps) {
  const { db, aiService, activeProfile, speakLessonAudio } = useApp();
  const nativeInfo = getLanguageInfo(nativeLanguage);
  const targetInfo = getLanguageInfo(targetLanguage);
  const speechProfile = getCefrSpeechProfile(level);
  const apiKey = activeProfile ? getActiveApiKey(activeProfile) : null;
  const providerName = activeProfile
    ? getProviderDisplayName(getProfileAiProvider(activeProfile))
    : 'AI';

  const [messages, setMessages] = useState<TurnMessage[]>([]);
  const [whiteboardCards, setWhiteboardCards] = useState<WhiteboardCard[]>([]);
  const [savedVocabBadges, setSavedVocabBadges] = useState<SavedVocabBadge[]>([]);
  const [unitStatusNotice, setUnitStatusNotice] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [sending, setSending] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionHandle | null>(null);
  const sttSupported = isSpeechRecognitionSupported();

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  async function submitTurn(userText: string, appendUserBubble = true) {
    if (!apiKey || !aiService.chatTutorTurn || sending) return;
    const clean = userText.trim();
    if (!clean) return;

    setSending(true);
    setErrorMessage(null);
    const historySnapshot = messages;
    if (appendUserBubble) {
      setMessages((prev) => [
        ...prev,
        { id: `turn-u-${Date.now()}`, role: 'learner', text: clean },
      ]);
    }

    try {
      const result = await aiService.chatTutorTurn(apiKey, {
        nativeLanguage,
        targetLanguage,
        level,
        mode,
        topic,
        activeGrammarUnit,
        upcomingUnits,
        deferredUnits,
        teacherNotes,
        history: historySnapshot,
        userMessage: clean,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `turn-t-${Date.now()}`,
          role: 'teacher',
          text: result.reply,
        },
      ]);

      if (autoSpeak) {
        void speakLessonAudio(result.reply, targetLanguage, 0.95);
      }

      if (result.whiteboardCard) {
        const card = result.whiteboardCard;
        setWhiteboardCards((prev) => [
          {
            id: `turn-wb-${Date.now()}`,
            title: card.title,
            explanation: card.explanation,
            correctExample: card.correctExample,
            ...(card.incorrectExample
              ? { incorrectExample: card.incorrectExample }
              : {}),
            createdAt: Date.now(),
          },
          ...prev,
        ]);
      }

      if (result.saveVocab) {
        const saved = await saveLiveVocabItem(db, courseId, result.saveVocab);
        setSavedVocabBadges((prev) => [
          { id: saved.id, term: saved.term, translation: saved.translation },
          ...prev,
        ]);
        onCurriculumDataChanged?.();
      }

      if (result.unitStatusUpdate) {
        await upsertGrammarProgress(db, {
          courseId,
          unitId: result.unitStatusUpdate.unitId,
          level,
          status: result.unitStatusUpdate.status,
          reason: result.unitStatusUpdate.reason,
        });
        setUnitStatusNotice(
          result.unitStatusUpdate.status === 'mastered'
            ? `Unit marked mastered: ${result.unitStatusUpdate.unitId}`
            : result.unitStatusUpdate.status === 'deferred'
              ? `Saved to revisit later (${result.unitStatusUpdate.unitId})`
              : `Practicing ${result.unitStatusUpdate.unitId}`
        );
        onCurriculumDataChanged?.();
      }

      if (result.teacherNote) {
        await addTeacherNote(db, {
          courseId,
          category: result.teacherNote.category,
          content: result.teacherNote.note,
          unitId: result.teacherNote.unitId ?? activeGrammarUnit?.id,
        });
        onCurriculumDataChanged?.();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not reach your AI teacher. Check your API key and connection.'
      );
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (!textInput.trim() || sending) return;
    const msg = textInput;
    setTextInput('');
    void submitTurn(msg, true);
  }

  function handleToggleDictation() {
    if (dictating) {
      recognitionRef.current?.stop();
      setDictating(false);
      return;
    }
    setDictating(true);
    recognitionRef.current = startSpeechRecognition(targetLanguage, {
      onResult: (transcript) => {
        setTextInput(transcript);
      },
      onError: (msg) => {
        setErrorMessage(msg);
      },
      onEnd: () => {
        setDictating(false);
      },
    });
  }

  if (!apiKey) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-3">
        <div className="flex items-center gap-2 font-semibold text-amber-900">
          <KeyRound className="w-5 h-5" />
          <span>API key required for AI Teacher</span>
        </div>
        <p className="text-sm text-amber-800">
          Add a Gemini API key (for Live streaming voice) or an OpenRouter API
          key (for turn-by-turn text &amp; audio coaching) in Settings.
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
          <span>Connect to the internet to practice with AI Teacher</span>
        </div>
        <p className="text-sm text-amber-800">
          Offline reviews, Cheat Sheets, and Study Guides remain available anytime.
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
      <div
        className={`bg-white rounded-2xl border border-slate-200 p-5 space-y-4 ${
          showWhiteboardColumn ? 'lg:col-span-3' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MessageSquare className="w-4 h-4 text-indigo-600" />
              <span>
                Turn-by-Turn {targetInfo.name} Coach · {level}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Powered by {providerName} with whiteboard cards, automatic review
              saving, and spoken playback.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Auto-speak replies</span>
          </label>
        </div>

        {/* Mode toggle */}
        <div className="grid sm:grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={mode === 'coach'}
            onClick={() => onModeChange?.('coach')}
            className={`rounded-xl border p-2.5 text-left text-xs transition ${
              mode === 'coach'
                ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-300'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="font-semibold text-slate-900">
              Guided Bilingual Coach
            </div>
            <div className="text-slate-600 mt-0.5">
              {speechProfile.nativeLanguageSharePct}% {nativeInfo.name} /{' '}
              {speechProfile.targetLanguageSharePct}% {targetInfo.name} for{' '}
              {level}.
            </div>
          </button>
          <button
            type="button"
            aria-pressed={mode === 'immersion'}
            onClick={() => onModeChange?.('immersion')}
            className={`rounded-xl border p-2.5 text-left text-xs transition ${
              mode === 'immersion'
                ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-300'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="font-semibold text-slate-900">
              Full Immersion Roleplay
            </div>
            <div className="text-slate-600 mt-0.5">
              100% {targetInfo.name} conversation tailored to {level}.
            </div>
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-800"
          >
            {errorMessage}
          </div>
        )}

        {messages.length === 0 ? (
          <button
            type="button"
            disabled={sending}
            onClick={() =>
              void submitTurn(
                buildLiveTeacherOpeningTurn({
                  mode,
                  level,
                  nativeLanguage,
                  targetLanguage,
                }),
                false
              )
            }
            className="w-full rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {sending ? 'Starting teacher turn...' : 'Start Turn-by-Turn Coach'}
          </button>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 max-h-80 overflow-y-auto space-y-2.5">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === 'learner' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-sm flex items-start gap-2 ${
                      msg.role === 'learner'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-900'
                    }`}
                  >
                    <span className="leading-relaxed">{msg.text}</span>
                    {msg.role === 'teacher' && (
                      <button
                        type="button"
                        onClick={() =>
                          void speakLessonAudio(msg.text, targetLanguage, 0.95)
                        }
                        aria-label="Replay teacher message"
                        className="rounded p-1 text-slate-400 hover:text-indigo-600 shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleFormSubmit} className="flex gap-2">
              <input
                type="text"
                aria-label="Reply to teacher"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                disabled={sending}
                placeholder={`Reply in ${targetInfo.name}${mode === 'coach' ? ` or ${nativeInfo.name}` : ''}...`}
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {sttSupported && (
                <button
                  type="button"
                  onClick={handleToggleDictation}
                  aria-label={dictating ? 'Stop voice input' : 'Speak reply'}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold shrink-0 ${
                    dictating
                      ? 'border-rose-400 bg-rose-50 text-rose-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {dictating ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>
              )}
              <button
                type="submit"
                aria-label="Send"
                disabled={!textInput.trim() || sending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
                <span>{sending ? '...' : 'Send'}</span>
              </button>
            </form>
          </>
        )}
      </div>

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
