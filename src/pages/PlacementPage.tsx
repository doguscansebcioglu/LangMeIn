import { useEffect, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { getCourse, updateCourseLevel } from '../db/repository';
import { getActiveApiKey, hasActiveApiKey } from '../domain/aiConfig';
import { CEFR_LEVELS, getLanguageInfo } from '../domain/languages';
import { scorePlacementTest } from '../domain/placement';
import type { CefrLevel, Course, PlacementQuestion } from '../domain/types';
import { AiClientError } from '../services/geminiClient';

export function PlacementPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { db, aiService, activeProfile, isOnline, setStorageError } = useApp();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [questions, setQuestions] = useState<PlacementQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [answers, setAnswers] = useState<
    Array<{ level: CefrLevel; correct: boolean }>
  >([]);
  const [manualLevel, setManualLevel] = useState<CefrLevel>('A1');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attemptNum, setAttemptNum] = useState(0);

  useEffect(() => {
    if (!activeProfile || !courseId) return;
    let cancelled = false;

    async function loadAndGenerate() {
      setLoading(true);
      setError(null);
      try {
        const found = await getCourse(db, courseId!);
        if (cancelled) return;
        if (!found || found.profileId !== activeProfile!.id) {
          navigate('/', { replace: true });
          return;
        }
        setCourse(found);

        const activeKey = getActiveApiKey(activeProfile);
        if (!activeKey) {
          setError('Add an AI API key in Settings to run the placement test.');
          setLoading(false);
          return;
        }
        if (!isOnline) {
          setError('Placement test requires an internet connection.');
          setLoading(false);
          return;
        }

        const qs = await aiService.generatePlacementTest(
          activeKey,
          {
            nativeLanguage: activeProfile!.nativeLanguage,
            targetLanguage: found.targetLanguage,
          }
        );
        if (cancelled) return;
        setQuestions(qs);
        setCurrentIdx(0);
        setSelectedIdx(null);
        setChecked(false);
        setAnswers([]);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof AiClientError
            ? err.userMessage
            : err instanceof Error
              ? err.message
              : 'Could not generate placement test.'
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadAndGenerate();
    return () => {
      cancelled = true;
    };
  }, [db, aiService, activeProfile, courseId, isOnline, navigate, attemptNum]);

  async function handleFinishWithLevel(chosenLevel: CefrLevel) {
    if (!course) return;
    try {
      await updateCourseLevel(db, course.id, chosenLevel, true);
      navigate(`/course/${course.id}`, { replace: true });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not save level.'
      );
    }
  }

  if (loading) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <Sparkles className="w-8 h-8 text-indigo-600 mx-auto animate-pulse" />
        <p className="font-medium text-slate-800">
          Preparing your 12-question placement test...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h1 className="text-xl font-bold text-slate-900">Placement Test</h1>
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
        <div className="flex flex-wrap gap-3">
          {hasActiveApiKey(activeProfile) && isOnline && (
            <button
              type="button"
              onClick={() => setAttemptNum((n) => n + 1)}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Try again
            </button>
          )}
          {!hasActiveApiKey(activeProfile) && (
            <Link
              to="/settings"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Open Settings
            </Link>
          )}
          <button
            type="button"
            onClick={() => handleFinishWithLevel('A1')}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Skip (Start at A1)
          </button>
        </div>
      </div>
    );
  }

  if (!course || questions.length === 0) return null;

  const langInfo = getLanguageInfo(course.targetLanguage);
  const done = answers.length === questions.length;

  if (done) {
    const recommended = scorePlacementTest(answers);
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900">
            Placement Complete
          </h1>
          <p className="text-lg font-semibold text-indigo-700">
            Recommended level: {recommended}
          </p>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          {CEFR_LEVELS.map((lvl) => {
            const lvlAnswers = answers.filter((a) => a.level === lvl);
            const right = lvlAnswers.filter((a) => a.correct).length;
            return (
              <div
                key={lvl}
                className="rounded-xl bg-slate-50 border border-slate-200 p-2.5"
              >
                <div className="text-xs font-bold text-slate-700">{lvl}</div>
                <div className="text-sm font-semibold text-slate-900">
                  {right}/{lvlAnswers.length}
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => handleFinishWithLevel(recommended)}
          className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Accept {recommended}
        </button>

        <div className="pt-4 border-t border-slate-200 flex items-center gap-3">
          <select
            aria-label="Choose starting level"
            value={manualLevel}
            onChange={(e) => setManualLevel(e.target.value as CefrLevel)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            {CEFR_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => handleFinishWithLevel(manualLevel)}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Use selected level
          </button>
        </div>
      </div>
    );
  }

  const question = questions[currentIdx];

  function handleCheck() {
    if (selectedIdx === null || checked) return;
    setChecked(true);
  }

  function handleNext() {
    if (selectedIdx === null) return;
    const isCorrect = selectedIdx === question.correctIndex;
    const nextAnswers = [...answers, { level: question.level, correct: isCorrect }];
    setAnswers(nextAnswers);
    if (nextAnswers.length === questions.length) {
      setManualLevel(scorePlacementTest(nextAnswers));
    } else {
      setCurrentIdx((idx) => idx + 1);
      setSelectedIdx(null);
      setChecked(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span className="font-semibold text-slate-900">
          {langInfo.name} Placement Test
        </span>
        <span>
          Question {currentIdx + 1} / {questions.length} ({question.level})
        </span>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <p className="text-lg font-semibold text-slate-900">
          {question.prompt}
        </p>

        <div className="grid gap-2.5">
          {question.options.map((option, idx) => {
            const isSelected = selectedIdx === idx;
            const isRight = checked && idx === question.correctIndex;
            const isWrong =
              checked && isSelected && idx !== question.correctIndex;
            return (
              <button
                key={`${idx}-${option}`}
                type="button"
                disabled={checked}
                onClick={() => setSelectedIdx(idx)}
                className={`w-full text-left rounded-xl border px-4 py-3 text-sm font-medium transition ${
                  isRight
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : isWrong
                      ? 'border-rose-400 bg-rose-50 text-rose-900'
                      : isSelected
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>

        {!checked ? (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={selectedIdx === null}
              onClick={handleCheck}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              Check
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <p className="text-sm text-slate-800">{question.explanation}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleNext}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                {currentIdx + 1 === questions.length
                  ? 'Finish test'
                  : 'Next question'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
