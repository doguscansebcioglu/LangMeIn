import { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Sparkles, WifiOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { createCourse, listCoursesForProfile } from '../db/repository';
import { hasActiveApiKey } from '../domain/aiConfig';
import { getAvailableTargetLanguages } from '../domain/languages';
import type { LanguageCode } from '../domain/types';

export function AddLanguagePage() {
  const { db, activeProfile, isOnline, setStorageError } = useApp();
  const navigate = useNavigate();

  const [existingTargets, setExistingTargets] = useState<LanguageCode[]>([]);
  const [selectedLang, setSelectedLang] = useState<LanguageCode | null>(null);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!activeProfile) return;
    let cancelled = false;
    setLoadingCourses(true);
    listCoursesForProfile(db, activeProfile.id)
      .then((courses) => {
        if (cancelled) return;
        const targets = courses.map((c) => c.targetLanguage);
        setExistingTargets(targets);
        const available = getAvailableTargetLanguages(
          activeProfile.nativeLanguage,
          targets
        );
        setSelectedLang(available[0]?.code ?? null);
      })
      .catch((err) => {
        if (!cancelled) {
          setStorageError(
            err instanceof Error ? err.message : 'Failed to load courses.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCourses(false);
      });
    return () => {
      cancelled = true;
    };
  }, [db, activeProfile, setStorageError]);

  if (!activeProfile) return null;

  const available = getAvailableTargetLanguages(
    activeProfile.nativeLanguage,
    existingTargets
  );
  const hasApiKey = hasActiveApiKey(activeProfile);
  const canStartPlacement = Boolean(selectedLang) && hasApiKey && isOnline;

  async function handleStartCourse(withPlacement: boolean) {
    if (!activeProfile || !selectedLang) return;
    setSubmitting(true);
    try {
      const course = await createCourse(db, {
        profileId: activeProfile.id,
        targetLanguage: selectedLang,
        level: 'A1',
        placementDone: !withPlacement,
      });
      if (withPlacement) {
        navigate(`/course/${course.id}/placement`);
      } else {
        navigate(`/course/${course.id}`);
      }
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not create course.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingCourses) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
        Loading languages...
      </div>
    );
  }

  if (available.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">
          All languages added
        </h1>
        <p className="text-sm text-slate-600">
          You have already started courses for every language available in v1.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Back to courses
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Choose a language to learn
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Each language tracks its own CEFR level, lessons, and spaced
          repetition schedule.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {available.map((lang) => {
          const active = selectedLang === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              onClick={() => setSelectedLang(lang.code)}
              aria-pressed={active}
              className={`rounded-2xl border p-4 text-left transition ${
                active
                  ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span className="inline-block text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 mb-2">
                {lang.shortCode}
              </span>
              <div className="font-semibold text-slate-900">{lang.name}</div>
              <div className="text-xs text-slate-500">{lang.nativeName}</div>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        {!hasApiKey && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-sm text-amber-900 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 shrink-0" />
              <span>
                Add your AI API key in Settings to take the placement test or
                generate lessons.
              </span>
            </div>
            <Link
              to="/settings"
              className="shrink-0 font-semibold underline hover:text-amber-700"
            >
              Open Settings
            </Link>
          </div>
        )}

        {hasApiKey && !isOnline && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-sm text-amber-900 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              You are offline. You can skip placement now and take it later when
              online.
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            disabled={!canStartPlacement || submitting}
            onClick={() => handleStartCourse(true)}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
          >
            <Sparkles className="w-4 h-4" />
            <span>Start Placement Test</span>
          </button>

          <button
            type="button"
            disabled={!selectedLang || submitting}
            onClick={() => handleStartCourse(false)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <span>Skip Placement (Start at A1)</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
