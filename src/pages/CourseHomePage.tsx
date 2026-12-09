import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  History,
  KeyRound,
  Mic,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import {
  getCourse,
  getDueItemsForCourse,
  getInProgressLesson,
  getLessonBundle,
  listCoursesForProfile,
  listGrammarProgressForCourse,
  listItemsForCourse,
  listLessonsForCourse,
  listTeacherNotesForCourse,
  updateCourseLevel,
} from '../db/repository';
import {
  getGrammarUnitsForCourse,
  selectNextCurriculumUnit,
  summarizeLevelProgress,
} from '../content/grammarCurriculum';
import { CEFR_LEVELS, getLanguageInfo } from '../domain/languages';
import {
  getProfileAiProvider,
  getProviderDisplayName,
  hasActiveApiKey,
  hasGeminiVoiceKey,
} from '../domain/aiConfig';
import type {
  CefrLevel,
  Course,
  GrammarProgress,
  Lesson,
  TeacherNote,
  VocabItem,
} from '../domain/types';

export function CourseHomePage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { db, activeProfile, isOnline, setStorageError } = useApp();
  const navigate = useNavigate();

  const [courses, setCourses] = useState<Course[]>([]);
  const [course, setCourse] = useState<Course | null>(null);
  const [inProgress, setInProgress] = useState<{
    lesson: Lesson;
    answeredCount: number;
    totalCount: number;
  } | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [grammarProgress, setGrammarProgress] = useState<GrammarProgress[]>([]);
  const [teacherNotes, setTeacherNotes] = useState<TeacherNote[]>([]);
  const [items, setItems] = useState<VocabItem[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!activeProfile || !courseId) return;
    setLoading(true);
    try {
      const [allCourses, currentCourse] = await Promise.all([
        listCoursesForProfile(db, activeProfile.id),
        getCourse(db, courseId),
      ]);

      if (!currentCourse || currentCourse.profileId !== activeProfile.id) {
        if (allCourses.length > 0) {
          navigate(`/course/${allCourses[0].id}`, { replace: true });
        } else {
          navigate('/add-language', { replace: true });
        }
        return;
      }

      const [
        pendingLesson,
        courseLessons,
        courseItems,
        dueItems,
        gp,
        tn,
      ] = await Promise.all([
        getInProgressLesson(db, currentCourse.id),
        listLessonsForCourse(db, currentCourse.id),
        listItemsForCourse(db, currentCourse.id),
        getDueItemsForCourse(db, currentCourse.id, Date.now(), 100),
        listGrammarProgressForCourse(db, currentCourse.id),
        listTeacherNotesForCourse(db, currentCourse.id),
      ]);

      let pendingDetail: {
        lesson: Lesson;
        answeredCount: number;
        totalCount: number;
      } | null = null;
      if (pendingLesson) {
        const bundle = await getLessonBundle(db, pendingLesson.id);
        if (bundle) {
          pendingDetail = {
            lesson: pendingLesson,
            answeredCount: bundle.answeredExerciseIds.size,
            totalCount: bundle.exercises.length,
          };
        }
      }

      setCourses(allCourses);
      setCourse(currentCourse);
      setInProgress(pendingDetail);
      setLessons(courseLessons);
      setGrammarProgress(gp);
      setTeacherNotes(tn);
      setItems(courseItems);
      setDueCount(dueItems.length);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not load course.'
      );
    } finally {
      setLoading(false);
    }
  }, [db, activeProfile, courseId, navigate, setStorageError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleLevelChange(level: CefrLevel) {
    if (!course) return;
    try {
      await updateCourseLevel(db, course.id, level);
      setCourse({ ...course, level });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Failed to update level.'
      );
    }
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading course...
      </div>
    );
  }

  if (!course || !activeProfile) {
    return null;
  }

  const langInfo = getLanguageInfo(course.targetLanguage);
  const providerName = getProviderDisplayName(
    getProfileAiProvider(activeProfile)
  );
  const hasApiKey = hasActiveApiKey(activeProfile);
  const hasVoiceKey = hasGeminiVoiceKey(activeProfile);
  const canGenerate = hasApiKey && isOnline;
  const now = Date.now();
  const levelUnits = getGrammarUnitsForCourse(
    course.targetLanguage,
    course.level
  );
  const grammarSummary = summarizeLevelProgress(levelUnits, grammarProgress);
  const nextGrammarUnit = selectNextCurriculumUnit(levelUnits, grammarProgress);
  const activeNotesCount = teacherNotes.filter((n) => !n.resolved).length;

  function formatStageLabel(lesson: Lesson): string {
    if (lesson.status === 'completed' || lesson.stage === 'completed') {
      return 'Completed';
    }
    if (lesson.stage === 'immerse') return 'Stage 1 · Immerse';
    if (lesson.stage === 'explain') return 'Stage 2 · Explain';
    if (lesson.stage === 'practice') return 'Stage 3 · Practice';
    if (lesson.stage === 'speak') return 'Stage 4 · Speak';
    return 'Practice';
  }

  return (
    <div className="space-y-6">
      {/* Language switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {courses.map((c) => {
          const info = getLanguageInfo(c.targetLanguage);
          const active = c.id === course.id;
          return (
            <Link
              key={c.id}
              to={`/course/${c.id}`}
              className={`rounded-xl px-3.5 py-2 text-sm font-semibold border transition ${
                active
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {info.name} · {c.level}
            </Link>
          );
        })}
        <Link
          to="/add-language"
          className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Plus className="w-4 h-4" />
          <span>Add language</span>
        </Link>
      </div>

      {/* Course Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {langInfo.name}{' '}
            <span className="text-slate-400 font-normal text-lg">
              ({langInfo.nativeName})
            </span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {items.length} vocabulary items saved ·{' '}
            {dueCount > 0 ? `${dueCount} due for review` : 'None due right now'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm text-slate-600 flex items-center gap-2">
            <span>Level</span>
            <select
              aria-label="Course level"
              value={course.level}
              onChange={(e) => handleLevelChange(e.target.value as CefrLevel)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900"
            >
              {CEFR_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </label>

          {canGenerate && (
            <Link
              to={`/course/${course.id}/placement`}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 underline"
            >
              Retake placement test
            </Link>
          )}
        </div>
      </div>

      {/* Unfinished lesson resume banner */}
      {inProgress && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-indigo-700">
              In-progress lesson
            </div>
            <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
              {inProgress.lesson.topic} ({inProgress.lesson.level})
            </h2>
            <p className="text-sm text-indigo-900/80">
              {formatStageLabel(inProgress.lesson)} · {inProgress.answeredCount}{' '}
              / {inProgress.totalCount} exercises answered
            </p>
          </div>
          <Link
            to={`/lesson/${inProgress.lesson.id}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 shrink-0"
          >
            <Play className="w-4 h-4" />
            <span>Continue lesson</span>
          </Link>
        </div>
      )}

      {/* Primary Action Cards */}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-700 font-semibold">
              <RefreshCw className="w-5 h-5" />
              <span>Review ({dueCount} due)</span>
            </div>
            <p className="text-sm text-slate-600 mt-1.5">
              Spaced-repetition practice on due words. Works 100% offline, and
              generates fresh variations when online with a key.
            </p>
          </div>
          {dueCount > 0 ? (
            <Link
              to={`/course/${course.id}/review`}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Review ({dueCount} due)
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-400"
            >
              Nothing due yet
            </button>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-700 font-semibold">
              <Sparkles className="w-5 h-5" />
              <span>New lesson</span>
            </div>
            <p className="text-sm text-slate-600 mt-1.5">
              Guided 4-stage lesson: dialogue immersion, grammar coaching,
              active recall, and live roleplay.
            </p>
          </div>

          {canGenerate ? (
            <Link
              to={`/course/${course.id}/new-lesson`}
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Start new lesson
            </Link>
          ) : !hasApiKey ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                {providerName} API key required
              </span>
              <Link to="/settings" className="font-semibold underline">
                Open Settings
              </Link>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-1.5">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Connect to the internet to generate a new lesson.</span>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-violet-700 font-semibold">
              <Mic className="w-5 h-5" />
              <span>Live AI Teacher ({course.level})</span>
            </div>
            <p className="text-sm text-slate-600 mt-1.5">
              Adaptive grammar lessons without choosing a topic — remembers
              your notes and guides mastery step by step.
            </p>
            <div className="mt-2 rounded-xl bg-violet-50 border border-violet-100 px-3 py-2 text-xs text-violet-950 space-y-0.5">
              {nextGrammarUnit && (
                <div>
                  <strong>Next:</strong> {nextGrammarUnit.title}
                </div>
              )}
              <div className="text-violet-700">
                {grammarSummary.masteredCount}/{grammarSummary.totalCount} units
                mastered
                {activeNotesCount > 0 ? ` · ${activeNotesCount} notes` : ''}
              </div>
            </div>
          </div>

          {hasVoiceKey && isOnline ? (
            <Link
              to={`/course/${course.id}/live-teacher`}
              className="inline-flex items-center justify-center rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
            >
              Speak with AI Teacher
            </Link>
          ) : !hasVoiceKey ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                Gemini key required
              </span>
              <Link to="/settings" className="font-semibold underline">
                Open Settings
              </Link>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-1.5">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Connect to the internet for live voice.</span>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-amber-700 font-semibold">
              <BookOpenCheck className="w-5 h-5" />
              <span>Cheat Sheets &amp; Study Guides</span>
            </div>
            <p className="text-sm text-slate-600 mt-1.5">
              Offline grammar tables, survival chunks, common mistake fixes,
              and A1–C2 CEFR roadmap for {langInfo.name}.
            </p>
          </div>
          <Link
            to={`/course/${course.id}/guides`}
            className="inline-flex items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          >
            Open Cheat Sheet &amp; Guides
          </Link>
        </div>
      </div>

      {/* Lessons History */}
      {lessons.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <History className="w-5 h-5 text-slate-600" />
            <span>Lessons ({lessons.length})</span>
          </h2>
          <div className="divide-y divide-slate-100">
            {lessons.map((lesson) => (
              <div
                key={lesson.id}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-medium text-slate-900">
                    {lesson.topic}{' '}
                    <span className="text-xs text-slate-500">
                      ({lesson.level})
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatStageLabel(lesson)}
                  </div>
                </div>
                <Link
                  to={`/lesson/${lesson.id}`}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  Open
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Vocabulary list */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-slate-600" />
          <span>Vocabulary ({items.length})</span>
        </h2>

        {items.length === 0 ? (
          <p className="text-sm text-slate-500">
            No vocabulary saved yet. Start your first lesson to build your deck.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => {
              const dueLabel =
                item.dueAt === null
                  ? 'Not yet practiced'
                  : item.dueAt <= now
                    ? 'Due now'
                    : `Due ${new Date(item.dueAt).toLocaleDateString()}`;
              return (
                <div
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {item.term}
                      {item.romanization && (
                        <span className="text-sm font-normal text-slate-500 ml-2">
                          ({item.romanization})
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-slate-600">
                      {item.translation}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                      Mastery {item.mastery}/5
                    </span>
                    <span
                      className={
                        item.dueAt !== null && item.dueAt <= now
                          ? 'font-semibold text-emerald-700'
                          : 'text-slate-500'
                      }
                    >
                      {dueLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
