import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, Sparkles, WifiOff } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  getCourse,
  listItemsForCourse,
  saveGeneratedLesson,
} from '../db/repository';
import {
  getActiveApiKey,
  getProfileAiProvider,
  getProviderDisplayName,
  hasActiveApiKey,
} from '../domain/aiConfig';
import { SUGGESTED_TOPICS, getLanguageInfo } from '../domain/languages';
import type { Course } from '../domain/types';
import { AiClientError } from '../services/geminiClient';

export function NewLessonPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const [searchParams] = useSearchParams();
  const initialTopic = searchParams.get('topic') ?? '';
  const { db, aiService, activeProfile, isOnline, setStorageError } = useApp();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [existingTerms, setExistingTerms] = useState<string[]>([]);
  const [topic, setTopic] = useState(initialTopic);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<{
    message: string;
    unauthorized?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!activeProfile || !courseId) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      getCourse(db, courseId),
      listItemsForCourse(db, courseId),
    ])
      .then(([found, items]) => {
        if (cancelled) return;
        if (!found || found.profileId !== activeProfile.id) {
          navigate('/', { replace: true });
          return;
        }
        setCourse(found);
        setExistingTerms(items.map((i) => i.term));
      })
      .catch((err) => {
        if (!cancelled) {
          setStorageError(
            err instanceof Error ? err.message : 'Could not load course.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [db, activeProfile, courseId, navigate, setStorageError]);

  async function runGeneration() {
    if (!activeProfile || !course) return;
    const trimmed = topic.trim();
    if (!trimmed) {
      setError({ message: 'Choose a suggested topic or type your own.' });
      return;
    }
    const activeKey = getActiveApiKey(activeProfile);
    if (!activeKey) {
      setError({
        message: 'Add an AI API key in Settings first.',
        unauthorized: true,
      });
      return;
    }

    setGenerating(true);
    setError(null);
    try {
      const generated = await aiService.generateLesson(activeKey, {
        nativeLanguage: activeProfile.nativeLanguage,
        targetLanguage: course.targetLanguage,
        level: course.level,
        topic: trimmed,
        existingTerms,
      });

      const saved = await saveGeneratedLesson(db, {
        courseId: course.id,
        topic: trimmed,
        level: course.level,
        generated,
      });

      navigate(`/lesson/${saved.lesson.id}`, { replace: true });
    } catch (err) {
      if (err instanceof AiClientError) {
        setError({
          message: err.userMessage,
          unauthorized: err.code === 'UNAUTHORIZED',
        });
      } else {
        setError({
          message:
            err instanceof Error
              ? err.message
              : 'Could not generate lesson. Please try again.',
        });
      }
    } finally {
      setGenerating(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runGeneration();
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading...
      </div>
    );
  }

  if (!course || !activeProfile) return null;

  const langInfo = getLanguageInfo(course.targetLanguage);
  const providerName = getProviderDisplayName(
    getProfileAiProvider(activeProfile)
  );
  const topics = SUGGESTED_TOPICS[course.level];
  const hasApiKey = hasActiveApiKey(activeProfile);

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            New {langInfo.name} Lesson ({course.level})
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Pick a topic or enter your own to generate 8 words and 10
            active-recall exercises.
          </p>
        </div>
        <Link
          to={`/course/${course.id}`}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </Link>
      </div>

      {!hasApiKey && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <KeyRound className="w-4 h-4 shrink-0" />
            Add a {providerName} API key to generate new lessons.
          </span>
          <Link to="/settings" className="font-semibold underline shrink-0">
            Open Settings
          </Link>
        </div>
      )}

      {!isOnline && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            You are offline. Connect to the internet to generate new lessons, or
            head back to run offline reviews.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 space-y-3"
        >
          <p>{error.message}</p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void runGeneration()}
              disabled={generating || !isOnline || !hasApiKey}
              className="rounded-xl bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-40"
            >
              Try again
            </button>
            {error.unauthorized && (
              <Link
                to="/settings"
                className="rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-800"
              >
                Check API key in Settings
              </Link>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
      >
        <div>
          <p className="text-sm font-medium text-slate-700 mb-2.5">
            Suggested {course.level} topics
          </p>
          <div className="flex flex-wrap gap-2">
            {topics.map((t) => {
              const selected = topic === t;
              return (
                <button
                  key={t}
                  type="button"
                  disabled={generating}
                  onClick={() => setTopic(t)}
                  aria-pressed={selected}
                  className={`rounded-xl border px-3.5 py-2 text-sm font-medium transition ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-200'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="lesson-topic"
            className="block text-sm font-medium text-slate-700 mb-1"
          >
            Or enter any custom topic
          </label>
          <input
            id="lesson-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Booking a train ticket"
            disabled={generating}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <button
          type="submit"
          disabled={generating || !hasApiKey || !isOnline || !topic.trim()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
        >
          <Sparkles className="w-4 h-4" />
          <span>{generating ? 'Generating lesson...' : 'Generate Lesson'}</span>
        </button>
      </form>
    </div>
  );
}
