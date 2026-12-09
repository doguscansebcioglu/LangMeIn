import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  GraduationCap,
  Mic,
  NotebookPen,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LiveTeacherRoom } from '../components/LiveTeacherRoom';
import { QuickReferencePanel } from '../components/QuickReferencePanel';
import { TurnCoachRoom } from '../components/TurnCoachRoom';
import {
  getGrammarUnitById,
  getGrammarUnitsForCourse,
  selectNextCurriculumUnit,
  summarizeLevelProgress,
} from '../content/grammarCurriculum';
import { useApp } from '../context/AppContext';
import {
  deleteTeacherNote,
  getCourse,
  listGrammarProgressForCourse,
  listTeacherNotesForCourse,
  toggleTeacherNoteResolved,
  updateCourseLevel,
} from '../db/repository';
import {
  getActiveApiKey,
  getGeminiVoiceKey,
  getProfileTtsVoice,
} from '../domain/aiConfig';
import { CEFR_LEVELS, getLanguageInfo } from '../domain/languages';
import type {
  Course,
  GrammarProgress,
  LiveTeacherMode,
  TeacherNote,
} from '../domain/types';

const PRESET_SCENARIOS = [
  'Free conversation',
  'Ordering coffee',
  'At the airport',
  'Asking for directions',
  'Job interview',
];

type TrackMode = 'adaptive' | 'free';

export function LiveTeacherPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const [searchParams] = useSearchParams();
  const initialUnitId = searchParams.get('unitId');
  const initialTopic = searchParams.get('topic');
  const { db, activeProfile, isOnline, setStorageError } = useApp();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [progressList, setProgressList] = useState<GrammarProgress[]>([]);
  const [notes, setNotes] = useState<TeacherNote[]>([]);
  const [trackMode, setTrackMode] = useState<TrackMode>(
    initialTopic ? 'free' : 'adaptive'
  );
  const [selectedUnitOverrideId, setSelectedUnitOverrideId] = useState<
    string | null
  >(initialUnitId);
  const [mode, setMode] = useState<LiveTeacherMode>('coach');
  const [topic, setTopic] = useState(initialTopic ?? 'Free conversation');
  const [coachEngine, setCoachEngine] = useState<'live' | 'turn'>('live');
  const [showCheatSheet, setShowCheatSheet] = useState(false);
  const [loading, setLoading] = useState(true);

  const reloadCurriculumState = useCallback(async () => {
    if (!courseId) return;
    try {
      const [found, gp, tn] = await Promise.all([
        getCourse(db, courseId),
        listGrammarProgressForCourse(db, courseId),
        listTeacherNotesForCourse(db, courseId),
      ]);
      if (!found) {
        navigate('/', { replace: true });
        return;
      }
      setCourse(found);
      setProgressList(gp);
      setNotes(tn);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Failed to load curriculum data.'
      );
    } finally {
      setLoading(false);
    }
  }, [db, courseId, navigate, setStorageError]);

  useEffect(() => {
    void reloadCurriculumState();
  }, [reloadCurriculumState]);

  async function handleAdvanceLevel() {
    if (!course) return;
    const idx = CEFR_LEVELS.indexOf(course.level);
    if (idx < 0 || idx >= CEFR_LEVELS.length - 1) return;
    const nextLevel = CEFR_LEVELS[idx + 1];
    try {
      await updateCourseLevel(db, course.id, nextLevel);
      setCourse({ ...course, level: nextLevel });
      setSelectedUnitOverrideId(null);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Failed to advance course level.'
      );
    }
  }

  async function handleToggleNote(note: TeacherNote) {
    try {
      await toggleTeacherNoteResolved(db, note.id, !note.resolved);
      await reloadCurriculumState();
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Failed to update teacher note.'
      );
    }
  }

  async function handleDeleteNote(noteId: string) {
    try {
      await deleteTeacherNote(db, noteId);
      await reloadCurriculumState();
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Failed to delete teacher note.'
      );
    }
  }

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
  const activeKey = getActiveApiKey(activeProfile);
  const useTurnCoach = !geminiVoiceKey && Boolean(activeKey)
    ? true
    : coachEngine === 'turn';
  const units = getGrammarUnitsForCourse(course.targetLanguage, course.level);
  const summary = summarizeLevelProgress(units, progressList);
  const autoUnit = selectNextCurriculumUnit(units, progressList);
  const activeUnit =
    trackMode === 'adaptive'
      ? (units.find((u) => u.id === selectedUnitOverrideId) ?? autoUnit)
      : null;

  const progressByUnit = new Map(progressList.map((p) => [p.unitId, p]));
  const deferredUnits = progressList
    .filter((p) => p.level === course.level && p.status === 'deferred')
    .map((p) => ({
      unitId: p.unitId,
      title: getGrammarUnitById(p.unitId)?.title ?? p.unitId,
      reason: p.reason,
    }));

  const upcomingUnits = units.filter((u) => {
    const status = progressByUnit.get(u.id)?.status;
    return u.id !== activeUnit?.id && status !== 'mastered';
  });

  const nextLevel =
    CEFR_LEVELS[CEFR_LEVELS.indexOf(course.level) + 1] ?? null;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Mic className="w-6 h-6 text-indigo-600" />
            <span>Speak with {langInfo.name} Teacher</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Adaptive grammar tutoring, strict mistake correction, and persistent
            teacher memory across sessions.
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
          <QuickReferencePanel language={course.targetLanguage} />
        </div>
      )}

      {/* Mode Switch: Adaptive Grammar vs Free Roleplay */}
      <div className="grid sm:grid-cols-2 gap-2.5 rounded-2xl bg-slate-100 p-1.5">
        <button
          type="button"
          onClick={() => setTrackMode('adaptive')}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            trackMode === 'adaptive'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Adaptive Grammar Curriculum ({course.level})</span>
        </button>
        <button
          type="button"
          onClick={() => setTrackMode('free')}
          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            trackMode === 'free'
              ? 'bg-white text-indigo-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Free Roleplay (Pick Topic)</span>
        </button>
      </div>

      {trackMode === 'adaptive' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-indigo-600">
                {course.level} Grammar Roadmap · {summary.masteredCount} /{' '}
                {summary.totalCount} mastered
                {summary.deferredCount > 0
                  ? ` · ${summary.deferredCount} deferred`
                  : ''}
              </div>
              {activeUnit && (
                <h2 className="text-base font-bold text-slate-900 mt-0.5">
                  Next Lesson: {activeUnit.title}
                </h2>
              )}
            </div>

            {summary.readyForNextLevel && nextLevel && (
              <button
                type="button"
                onClick={() => void handleAdvanceLevel()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <ArrowUpCircle className="w-4 h-4" />
                <span>Advance to {nextLevel}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {units.map((unit) => {
              const status = progressByUnit.get(unit.id)?.status ?? 'not_started';
              const isSelected = activeUnit?.id === unit.id;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => setSelectedUnitOverrideId(unit.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-300'
                      : status === 'mastered'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : status === 'deferred'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {status === 'mastered' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  {status === 'deferred' && (
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                  )}
                  <span>
                    {unit.order}. {unit.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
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
      )}

      {/* Coach Engine Toggle when both Live & Turn-by-Turn are possible */}
      {geminiVoiceKey && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <span className="text-slate-500">Mode:</span>
          <button
            type="button"
            onClick={() => setCoachEngine('live')}
            className={`rounded-lg px-2.5 py-1 font-medium ${
              coachEngine === 'live'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Live Streaming Voice
          </button>
          <button
            type="button"
            onClick={() => setCoachEngine('turn')}
            className={`rounded-lg px-2.5 py-1 font-medium ${
              coachEngine === 'turn'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Turn-by-Turn Chat + Audio
          </button>
        </div>
      )}

      {/* Teacher + Side-by-Side Whiteboard */}
      {useTurnCoach ? (
        <TurnCoachRoom
          isOnline={isOnline}
          nativeLanguage={activeProfile.nativeLanguage}
          targetLanguage={course.targetLanguage}
          level={course.level}
          mode={mode}
          onModeChange={setMode}
          courseId={course.id}
          topic={trackMode === 'free' ? topic : undefined}
          activeGrammarUnit={activeUnit}
          upcomingUnits={upcomingUnits}
          deferredUnits={deferredUnits}
          teacherNotes={notes}
          onCurriculumDataChanged={() => void reloadCurriculumState()}
        />
      ) : (
        <LiveTeacherRoom
          geminiApiKey={geminiVoiceKey}
          ttsVoice={getProfileTtsVoice(activeProfile)}
          isOnline={isOnline}
          nativeLanguage={activeProfile.nativeLanguage}
          targetLanguage={course.targetLanguage}
          level={course.level}
          mode={mode}
          onModeChange={setMode}
          courseId={course.id}
          topic={trackMode === 'free' ? topic : undefined}
          activeGrammarUnit={activeUnit}
          upcomingUnits={upcomingUnits}
          deferredUnits={deferredUnits}
          teacherNotes={notes}
          onCurriculumDataChanged={() => void reloadCurriculumState()}
        />
      )}

      {/* Persistent Teacher Notebook */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <NotebookPen className="w-4 h-4 text-indigo-600" />
            <span>Teacher Notebook ({notes.length})</span>
          </h2>
          <span className="text-xs text-slate-500">
            Remembered automatically before every live lesson
          </span>
        </div>

        {notes.length === 0 ? (
          <p className="text-xs text-slate-500">
            No teacher notes recorded yet. Mistakes, strengths, and focus areas
            from your live sessions will appear here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {notes.map((note) => (
              <div
                key={note.id}
                className="py-2.5 flex items-start justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        note.category === 'mistake'
                          ? 'bg-rose-100 text-rose-800'
                          : note.category === 'strength'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      {note.category}
                    </span>
                    {note.resolved && (
                      <span className="text-[11px] font-medium text-emerald-700">
                        Resolved
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-sm ${
                      note.resolved
                        ? 'line-through text-slate-400'
                        : 'text-slate-800'
                    }`}
                  >
                    {note.content}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleNote(note)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {note.resolved ? 'Reopen' : 'Resolve'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteNote(note.id)}
                    aria-label="Delete teacher note"
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
