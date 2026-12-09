import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpenCheck, Mic } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LiveTeacherRoom } from '../components/LiveTeacherRoom';
import { MarkdownView } from '../components/MarkdownView';
import { getLanguageCheatSheet } from '../content/curriculumRegistry';
import { useApp } from '../context/AppContext';
import { getCourse } from '../db/repository';
import { getGeminiVoiceKey, getProfileTtsVoice } from '../domain/aiConfig';
import { getLanguageInfo } from '../domain/languages';
import type { Course, LiveTeacherMode } from '../domain/types';

const PRESET_SCENARIOS = [
  'Free conversation',
  'Ordering coffee',
  'At the airport',
  'Asking for directions',
  'Job interview',
];

export function LiveTeacherPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { db, activeProfile, isOnline, setStorageError } = useApp();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [mode, setMode] = useState<LiveTeacherMode>('coach');
  const [topic, setTopic] = useState('Free conversation');
  const [showCheatSheet, setShowCheatSheet] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const found = await getCourse(db, courseId!);
        if (cancelled) return;
        if (!found) {
          navigate('/', { replace: true });
          return;
        }
        setCourse(found);
      } catch (err) {
        if (!cancelled) {
          setStorageError(
            err instanceof Error ? err.message : 'Failed to load course.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [db, courseId, navigate, setStorageError]);

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading Live AI Teacher...
      </div>
    );
  }

  if (!course || !activeProfile) return null;

  const langInfo = getLanguageInfo(course.targetLanguage);
  const geminiVoiceKey = getGeminiVoiceKey(activeProfile);

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Mic className="w-6 h-6 text-indigo-600" />
            <span>Speak with {langInfo.name} Teacher</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Practice natural conversation with gentle recasting and live
            transcripts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCheatSheet((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>{showCheatSheet ? 'Hide Cheat Sheet' : 'Cheat Sheet'}</span>
          </button>
          <Link
            to={`/course/${course.id}`}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </Link>
        </div>
      </div>

      {showCheatSheet && (
        <div className="bg-white rounded-2xl border border-amber-200 p-4 max-h-80 overflow-y-auto">
          <MarkdownView content={getLanguageCheatSheet(course.targetLanguage)} />
        </div>
      )}

      {/* Topic / Scenario selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Pick a scenario or type your own
        </p>
        <div className="flex flex-wrap gap-2">
          {PRESET_SCENARIOS.map((preset) => {
            const active = topic === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() => setTopic(preset)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
        <input
          type="text"
          aria-label="Custom conversation topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Or type any scenario..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <LiveTeacherRoom
        geminiApiKey={geminiVoiceKey}
        ttsVoice={getProfileTtsVoice(activeProfile)}
        isOnline={isOnline}
        nativeLanguage={activeProfile.nativeLanguage}
        targetLanguage={course.targetLanguage}
        level={course.level}
        mode={mode}
        onModeChange={setMode}
        topic={topic}
      />
    </div>
  );
}
