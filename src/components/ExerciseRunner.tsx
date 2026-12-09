import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { gradeMultipleChoice, gradeTextAnswer } from '../domain/grading';
import {
  advanceSession,
  isSessionComplete,
  submitSessionAnswer,
  type SessionState,
  type SessionStats,
  type SessionStep,
} from '../domain/sessionEngine';
import type { LanguageCode } from '../domain/types';
import {
  hasVoiceForLanguage,
  isSpeechRecognitionSupported,
  resolveExerciseForDisplay,
  speakText,
  startSpeechRecognition,
  waitForVoices,
  type SpeechRecognitionHandle,
} from '../services/speech';

export interface ExerciseAnswerOutcome {
  correct: boolean;
  hintUsed: boolean;
  accentWarning: boolean;
  shouldUpdateMastery: boolean;
  requeued: boolean;
}

export interface ExerciseRunnerProps {
  initialSession: SessionState;
  targetLanguage: LanguageCode;
  nativeLanguage?: LanguageCode;
  title: string;
  exitHref: string;
  onRecordAnswer: (
    step: SessionStep,
    outcome: ExerciseAnswerOutcome
  ) => Promise<void> | void;
  onComplete: (stats: SessionStats) => Promise<void> | void;
  onSpeakText?: (
    text: string,
    langCode: LanguageCode,
    rate?: number
  ) => Promise<void> | void;
  defaultAudioRate?: number;
  voiceAvailableOverride?: boolean;
}

interface SubmittedFeedback {
  rawCorrect: boolean;
  effectiveCorrect: boolean;
  hintUsed: boolean;
  accentWarning: boolean;
  requeued: boolean;
  canonicalAnswer: string;
  romanization?: string;
  explanation: string;
}

export function ExerciseRunner({
  initialSession,
  targetLanguage,
  nativeLanguage,
  title,
  exitHref,
  onRecordAnswer,
  onComplete,
  onSpeakText,
  defaultAudioRate = 1,
  voiceAvailableOverride,
}: ExerciseRunnerProps) {
  function playAudio(text: string, rate = defaultAudioRate) {
    if (onSpeakText) {
      void onSpeakText(text, targetLanguage, rate);
    } else {
      speakText(text, targetLanguage, rate);
    }
  }
  const [session, setSession] = useState<SessionState>(initialSession);
  const [voiceAvailable, setVoiceAvailable] = useState<boolean>(() =>
    voiceAvailableOverride !== undefined
      ? voiceAvailableOverride
      : hasVoiceForLanguage(targetLanguage)
  );
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [textInput, setTextInput] = useState('');
  const [hintVisible, setHintVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<SubmittedFeedback | null>(null);
  const [dictating, setDictating] = useState(false);
  const [dictationError, setDictationError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionHandle | null>(null);
  const sttSupported = isSpeechRecognitionSupported();

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (voiceAvailableOverride !== undefined) {
      setVoiceAvailable(voiceAvailableOverride);
      return;
    }
    let cancelled = false;
    waitForVoices().then((voices) => {
      if (!cancelled) {
        setVoiceAvailable(hasVoiceForLanguage(targetLanguage, voices));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [targetLanguage, voiceAvailableOverride]);

  const currentStep = session.queue[session.currentIndex];
  if (!currentStep) {
    return null;
  }

  const { exercise: displayExercise, convertedFromListening } =
    resolveExerciseForDisplay(currentStep.exercise, voiceAvailable);
  const payload = displayExercise.payload;

  const progressPct = Math.round(
    (session.currentIndex / Math.max(1, session.queue.length)) * 100
  );

  const canCheck =
    !submitting &&
    feedback === null &&
    (payload.type === 'multiple_choice'
      ? selectedIndex !== null
      : textInput.trim().length > 0);

  async function handleSubmit(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!canCheck) return;

    setSubmitting(true);
    try {
      let rawCorrect = false;
      let accentWarning = false;
      let canonicalAnswer = '';

      if (payload.type === 'multiple_choice') {
        const res = gradeMultipleChoice(
          selectedIndex as number,
          payload.correctIndex
        );
        rawCorrect = res.correct;
        canonicalAnswer = payload.options[payload.correctIndex];
      } else {
        const res = gradeTextAnswer(textInput, payload.acceptedAnswers);
        rawCorrect = res.correct;
        accentWarning = res.accentWarning;
        canonicalAnswer = payload.acceptedAnswers[0];
      }

      const {
        nextState,
        shouldUpdateMastery,
        effectiveCorrect,
        requeued,
      } = submitSessionAnswer(session, {
        correct: rawCorrect,
        hintUsed: hintVisible,
      });

      await onRecordAnswer(currentStep, {
        correct: rawCorrect,
        hintUsed: hintVisible,
        accentWarning,
        shouldUpdateMastery,
        requeued,
      });

      setSession(nextState);
      setFeedback({
        rawCorrect,
        effectiveCorrect,
        hintUsed: hintVisible,
        accentWarning,
        requeued,
        canonicalAnswer,
        romanization: currentStep.item.romanization,
        explanation: payload.explanation,
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleContinue() {
    recognitionRef.current?.stop();
    setDictating(false);
    setDictationError(null);
    const next = advanceSession(session);
    setSelectedIndex(null);
    setTextInput('');
    setHintVisible(false);
    setFeedback(null);

    if (isSessionComplete(next)) {
      await onComplete(next.stats);
    } else {
      setSession(next);
    }
  }

  function handleToggleDictation(langCode: LanguageCode) {
    if (dictating) {
      recognitionRef.current?.stop();
      setDictating(false);
      return;
    }
    setDictationError(null);
    setDictating(true);
    recognitionRef.current = startSpeechRecognition(langCode, {
      onResult: (transcript) => {
        setTextInput(transcript);
      },
      onError: (msg) => {
        setDictationError(msg);
      },
      onEnd: () => {
        setDictating(false);
      },
    });
  }

  const typeLabel =
    payload.type === 'multiple_choice'
      ? 'Multiple choice'
      : payload.type === 'type_translation'
        ? 'Type translation'
        : payload.type === 'fill_blank'
          ? 'Fill in the blank'
          : 'Listening';

  return (
    <div className="max-w-xl mx-auto space-y-5">
      {/* Header & progress */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">{title}</h1>
          <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
            <span>
              {session.currentIndex + 1} / {session.queue.length}
            </span>
            <span>•</span>
            <span>{typeLabel}</span>
            {currentStep.isRetry && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 font-medium">
                <RotateCcw className="w-3 h-3" />
                Practice again
              </span>
            )}
          </div>
        </div>
        <Link
          to={exitHref}
          aria-label="Exit session"
          className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </Link>
      </div>

      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
        <div
          className="h-full bg-indigo-600 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        {convertedFromListening && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
            No speech voice available for this language on your device —
            switched to typed translation.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {payload.type === 'multiple_choice' && (
            <>
              <p className="text-lg font-semibold text-slate-900">
                {payload.prompt}
              </p>
              <div className="grid gap-2.5">
                {payload.options.map((option, idx) => {
                  const isSelected = selectedIndex === idx;
                  const isCorrectOption =
                    feedback !== null && idx === payload.correctIndex;
                  const isWrongSelected =
                    feedback !== null &&
                    isSelected &&
                    idx !== payload.correctIndex;

                  return (
                    <button
                      key={`${idx}-${option}`}
                      type="button"
                      disabled={feedback !== null}
                      onClick={() => setSelectedIndex(idx)}
                      className={`w-full text-left rounded-xl border px-4 py-3 text-sm font-medium transition ${
                        isCorrectOption
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                          : isWrongSelected
                            ? 'border-rose-400 bg-rose-50 text-rose-900'
                            : isSelected
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-200'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {payload.type === 'type_translation' && (
            <>
              <div className="text-xs font-medium uppercase tracking-wide text-indigo-600">
                {payload.direction === 'native_to_target'
                  ? 'Translate to target language'
                  : 'Translate to your language'}
              </div>
              <p className="text-lg font-semibold text-slate-900">
                {payload.prompt}
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Your answer"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  disabled={feedback !== null}
                  placeholder="Type your answer..."
                  autoComplete="off"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
                />
                {sttSupported &&
                  feedback === null &&
                  (payload.direction === 'native_to_target' || nativeLanguage) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleDictation(
                          payload.direction === 'native_to_target'
                            ? targetLanguage
                            : (nativeLanguage ?? targetLanguage)
                        )
                      }
                      aria-label={dictating ? 'Stop voice input' : 'Speak answer'}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold shrink-0 transition ${
                        dictating
                          ? 'border-rose-400 bg-rose-50 text-rose-700'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {dictating ? (
                        <>
                          <MicOff className="w-4 h-4" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          <span>Speak</span>
                        </>
                      )}
                    </button>
                  )}
              </div>
            </>
          )}

          {payload.type === 'fill_blank' && (
            <>
              <p className="text-sm font-medium text-slate-600">
                {payload.prompt}
              </p>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-lg font-medium text-slate-900 leading-relaxed">
                {payload.sentenceWithBlank.split('___').map((part, idx, arr) => (
                  <span key={idx}>
                    {part}
                    {idx < arr.length - 1 && (
                      <span className="inline-block mx-1 px-3 py-0.5 rounded-lg border-b-2 border-indigo-500 bg-indigo-50 text-indigo-700 font-semibold">
                        {feedback ? feedback.canonicalAnswer : '_____'}
                      </span>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Your answer"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  disabled={feedback !== null}
                  placeholder="Type the missing word..."
                  autoComplete="off"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
                />
                {sttSupported && feedback === null && (
                  <button
                    type="button"
                    onClick={() => handleToggleDictation(targetLanguage)}
                    aria-label={dictating ? 'Stop voice input' : 'Speak answer'}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold shrink-0 transition ${
                      dictating
                        ? 'border-rose-400 bg-rose-50 text-rose-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {dictating ? (
                      <>
                        <MicOff className="w-4 h-4" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>Speak</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </>
          )}

          {payload.type === 'listening' && (
            <>
              <p className="text-sm font-medium text-slate-600">
                Listen and type what you hear:
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => playAudio(payload.spokenText, defaultAudioRate)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Play audio</span>
                </button>
                <button
                  type="button"
                  onClick={() => playAudio(payload.spokenText, 0.7)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span>Slow (0.7x)</span>
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Your answer"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  disabled={feedback !== null}
                  placeholder="Type what you heard..."
                  autoComplete="off"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
                />
                {sttSupported && feedback === null && (
                  <button
                    type="button"
                    onClick={() => handleToggleDictation(targetLanguage)}
                    aria-label={dictating ? 'Stop voice input' : 'Speak answer'}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold shrink-0 transition ${
                      dictating
                        ? 'border-rose-400 bg-rose-50 text-rose-700'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {dictating ? (
                      <>
                        <MicOff className="w-4 h-4" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>Speak</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </>
          )}

          {dictationError && feedback === null && (
            <div className="text-xs text-rose-600">{dictationError}</div>
          )}

          {hintVisible && feedback === null && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-sm text-amber-900 space-y-1">
              <div className="font-medium">Hint: {payload.hint}</div>
              <div className="text-xs text-amber-700">
                Hint used — this item won&apos;t increase mastery.
              </div>
            </div>
          )}

          {feedback === null && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={hintVisible}
                onClick={() => setHintVisible(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Show hint</span>
              </button>

              <button
                type="submit"
                disabled={!canCheck}
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
              >
                Check
              </button>
            </div>
          )}
        </form>

        {feedback !== null && (
          <div
            className={`rounded-xl border p-4 space-y-2.5 ${
              feedback.effectiveCorrect
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-rose-50 border-rose-200 text-rose-950'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {feedback.effectiveCorrect ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span>
                {feedback.effectiveCorrect
                  ? feedback.accentWarning
                    ? 'Correct! Watch the accents.'
                    : 'Correct!'
                  : feedback.hintUsed && feedback.rawCorrect
                    ? 'Matched, but hint was used (counts as incorrect for mastery).'
                    : 'Not quite.'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">Answer:</span>
              <span className="font-semibold">{feedback.canonicalAnswer}</span>
              {feedback.romanization && targetLanguage === 'ja' && (
                <span className="text-slate-600">
                  ({feedback.romanization})
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  playAudio(
                    payload.type === 'type_translation' &&
                      payload.direction === 'target_to_native'
                      ? currentStep.item.term
                      : feedback.canonicalAnswer,
                    defaultAudioRate
                  )
                }
                aria-label="Hear pronunciation"
                className="inline-flex items-center gap-1 rounded-lg bg-white/80 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-white"
              >
                <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                <span>Hear</span>
              </button>
            </div>

            <p className="text-sm opacity-90">{feedback.explanation}</p>

            {feedback.requeued && (
              <div className="text-xs font-medium text-amber-800 bg-amber-100/80 inline-block rounded-lg px-2.5 py-1">
                Re-queued for practice at the end of this session
              </div>
            )}

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={handleContinue}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
