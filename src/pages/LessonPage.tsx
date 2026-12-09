import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  MessageSquare,
  Mic,
  Volume2,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ExerciseRunner,
  type ExerciseAnswerOutcome,
} from '../components/ExerciseRunner';
import { LiveTeacherRoom } from '../components/LiveTeacherRoom';
import { MarkdownView } from '../components/MarkdownView';
import { QuickReferencePanel } from '../components/QuickReferencePanel';
import { SessionSummaryCard } from '../components/SessionSummaryCard';
import {
  getCefrSpeechProfile,
} from '../content/curriculumRegistry';
import { useApp } from '../context/AppContext';
import {
  getCourse,
  getLessonBundle,
  markLessonCompleted,
  recordAttemptAndUpdateItem,
  updateLessonStage,
} from '../db/repository';
import {
  getGeminiVoiceKey,
  getProfileTtsVoice,
  isProfileTtsEnabled,
} from '../domain/aiConfig';
import { getLanguageInfo } from '../domain/languages';
import {
  createLessonSession,
  type SessionState,
  type SessionStats,
  type SessionStep,
} from '../domain/sessionEngine';
import type {
  Course,
  Lesson,
  LessonStage,
  LiveTeacherMode,
  VocabItem,
} from '../domain/types';

type ActiveUiStage = Exclude<LessonStage, 'completed'>;

const STAGE_TABS: ReadonlyArray<{ id: ActiveUiStage; label: string }> = [
  { id: 'immerse', label: '1. Immerse' },
  { id: 'explain', label: '2. Explain' },
  { id: 'practice', label: '3. Practice' },
  { id: 'speak', label: '4. Speak' },
];

export function LessonPage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const { db, activeProfile, isOnline, speakLessonAudio, setStorageError } =
    useApp();
  const navigate = useNavigate();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [items, setItems] = useState<VocabItem[]>([]);
  const [initialSession, setInitialSession] = useState<SessionState | null>(
    null
  );
  const [activeStage, setActiveStage] = useState<ActiveUiStage>('practice');
  const [completedStats, setCompletedStats] = useState<SessionStats | null>(
    null
  );
  const [showDoneSummary, setShowDoneSummary] = useState(false);
  const [revealedLines, setRevealedLines] = useState<Set<number>>(new Set());
  const [showAllTranslations, setShowAllTranslations] = useState(false);
  const [showCheatSheet, setShowCheatSheet] = useState(false);
  const [teacherMode, setTeacherMode] = useState<LiveTeacherMode>('coach');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!lessonId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const bundle = await getLessonBundle(db, lessonId!);
        if (cancelled) return;
        if (!bundle) {
          navigate('/', { replace: true });
          return;
        }
        const foundCourse = await getCourse(db, bundle.lesson.courseId);
        if (cancelled) return;
        if (!foundCourse) {
          navigate('/', { replace: true });
          return;
        }

        const itemsById = new Map(bundle.items.map((item) => [item.id, item]));
        const session = createLessonSession(
          bundle.exercises,
          itemsById,
          bundle.answeredExerciseIds
        );

        const isV2 = Boolean(bundle.lesson.dialogue && bundle.lesson.teachingNotes);
        let startingStage: ActiveUiStage = 'practice';
        if (isV2) {
          if (
            bundle.lesson.stage === 'explain' ||
            bundle.lesson.stage === 'practice' ||
            bundle.lesson.stage === 'speak'
          ) {
            startingStage = bundle.lesson.stage;
          } else {
            startingStage = 'immerse';
          }
        }

        setLesson(bundle.lesson);
        setCourse(foundCourse);
        setItems(bundle.items);
        setInitialSession(session);
        setActiveStage(startingStage);
        setShowDoneSummary(false);

        if (session.queue.length === 0) {
          setCompletedStats(session.stats);
          if (!isV2) {
            await markLessonCompleted(db, bundle.lesson.id);
            if (!cancelled) {
              setShowDoneSummary(true);
            }
          }
        } else {
          setCompletedStats(null);
        }
      } catch (err) {
        if (!cancelled) {
          setStorageError(
            err instanceof Error ? err.message : 'Failed to load lesson.'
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
  }, [db, lessonId, navigate, setStorageError]);

  async function goToStage(nextStage: ActiveUiStage) {
    setActiveStage(nextStage);
    if (lesson && lesson.status !== 'completed') {
      try {
        await updateLessonStage(db, lesson.id, nextStage);
        setLesson({ ...lesson, stage: nextStage });
      } catch (err) {
        setStorageError(
          err instanceof Error ? err.message : 'Failed to save stage progress.'
        );
      }
    }
  }

  async function handleRecordAnswer(
    step: SessionStep,
    outcome: ExerciseAnswerOutcome
  ) {
    try {
      await recordAttemptAndUpdateItem(db, {
        exerciseId: step.exercise.id,
        itemId: step.item.id,
        exerciseType: step.exercise.type,
        correct: outcome.correct,
        hintUsed: outcome.hintUsed,
        shouldUpdateMastery: outcome.shouldUpdateMastery,
      });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Failed to save progress.'
      );
    }
  }

  async function handlePracticeComplete(stats: SessionStats) {
    setCompletedStats(stats);
    if (!lesson) return;
    const isV2 = Boolean(lesson.dialogue && lesson.teachingNotes);

    if (!isV2) {
      try {
        await markLessonCompleted(db, lesson.id);
        setLesson({ ...lesson, status: 'completed', stage: 'completed' });
      } catch (err) {
        setStorageError(
          err instanceof Error ? err.message : 'Failed to finalize lesson.'
        );
      }
      setShowDoneSummary(true);
      return;
    }

    await goToStage('speak');
  }

  async function handleFinishV2Lesson() {
    if (!lesson || !course) return;
    try {
      await markLessonCompleted(db, lesson.id);
      setLesson({ ...lesson, status: 'completed', stage: 'completed' });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Failed to complete lesson.'
      );
      return;
    }
    if (completedStats) {
      setShowDoneSummary(true);
    } else {
      navigate(`/course/${course.id}`);
    }
  }

  function toggleLineTranslation(index: number) {
    setRevealedLines((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading lesson...
      </div>
    );
  }

  if (!lesson || !course || !initialSession || !activeProfile) {
    return null;
  }

  const isV2 = Boolean(lesson.dialogue && lesson.teachingNotes);
  const geminiVoiceKey = getGeminiVoiceKey(activeProfile);
  const hdTtsReady = Boolean(
    geminiVoiceKey && isProfileTtsEnabled(activeProfile) && isOnline
  );
  const targetLang = course.targetLanguage;
  const targetInfo = getLanguageInfo(targetLang);
  const levelSpeechRate = getCefrSpeechProfile(course.level).defaultAudioRate;

  if (showDoneSummary && completedStats) {
    return (
      <SessionSummaryCard
        title="Lesson Complete!"
        subtitle={`${lesson.topic} (${lesson.level})`}
        stats={completedStats}
        backHref={`/course/${course.id}`}
      />
    );
  }

  // Legacy v1 lesson falls back cleanly to ExerciseRunner only
  if (!isV2) {
    return (
      <ExerciseRunner
        initialSession={initialSession}
        targetLanguage={targetLang}
        title={`${lesson.topic} (${lesson.level})`}
        exitHref={`/course/${course.id}`}
        onRecordAnswer={handleRecordAnswer}
        onComplete={handlePracticeComplete}
        onSpeakText={speakLessonAudio}
        defaultAudioRate={levelSpeechRate}
        voiceAvailableOverride={hdTtsReady ? true : undefined}
      />
    );
  }

  const dialogue = lesson.dialogue!;
  const notes = lesson.teachingNotes!;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {lesson.topic}{' '}
            <span className="text-sm font-semibold text-indigo-600">
              ({lesson.level})
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {targetInfo.name} Guided Lesson
          </p>
        </div>
        <Link
          to={`/course/${course.id}`}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Course</span>
        </Link>
      </div>

      {/* 4-Stage Stepper */}
      <nav
        aria-label="Lesson stages"
        className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1.5"
      >
        {STAGE_TABS.map((tab) => {
          const active = activeStage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => void goToStage(tab.id)}
              className={`rounded-xl px-2 py-2 text-xs sm:text-sm font-semibold transition text-center ${
                active
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Stage 1: Immerse */}
      {activeStage === 'immerse' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-600">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Stage 1 · Listen &amp; Immerse</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-1">
                {dialogue.title}
              </h2>
              <p className="text-sm text-slate-600">{dialogue.setting}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllTranslations((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {showAllTranslations ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide translations</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Show all translations</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-3">
            {dialogue.lines.map((line, idx) => {
              const showTrans = showAllTranslations || revealedLines.has(idx);
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                      {line.speaker}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void speakLessonAudio(
                            line.text,
                            targetLang,
                            levelSpeechRate
                          )
                        }
                        aria-label={`Play line ${idx + 1}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Listen</span>
                      </button>
                      {!showAllTranslations && (
                        <button
                          type="button"
                          onClick={() => toggleLineTranslation(idx)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
                        >
                          {showTrans ? 'Hide' : 'Translate'}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-base font-medium text-slate-900">
                    {line.text}
                  </p>
                  {line.romanization && (
                    <p className="text-xs text-slate-500">{line.romanization}</p>
                  )}
                  {showTrans && (
                    <p className="text-sm text-indigo-900/80 pt-1 border-t border-slate-200/70">
                      {line.translation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void goToStage('explain')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <span>Continue to Explanation</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stage 2: Explain & Notice */}
      {activeStage === 'explain' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-600">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Stage 2 · Teacher Explanation &amp; Patterns</span>
            </div>
            <div className="text-sm text-slate-800 leading-relaxed">
              <MarkdownView content={notes.overview} />
            </div>

            <div className="space-y-3">
              {notes.patterns.map((pat, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 space-y-1.5"
                >
                  <h3 className="text-sm font-bold text-slate-900">
                    {pat.title}
                  </h3>
                  <div className="text-sm text-slate-700">
                    <MarkdownView content={pat.explanation} />
                  </div>
                  <p className="text-xs font-medium text-indigo-800 bg-white/80 rounded-lg px-2.5 py-1.5 border border-indigo-100">
                    Example: {pat.example}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5">
              <Lightbulb className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950">
                <span className="font-semibold">Cultural tip: </span>
                {notes.culturalTip}
              </div>
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowCheatSheet((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <BookOpenCheck className="w-3.5 h-3.5" />
                <span>
                  {showCheatSheet
                    ? `Hide ${targetInfo.name} Cheat Sheet`
                    : `Show ${targetInfo.name} Quick Cheat Sheet`}
                </span>
              </button>
              <Link
                to={`/course/${course.id}/guides`}
                className="text-xs font-medium text-indigo-600 underline hover:text-indigo-800"
              >
                Open full Study Guides
              </Link>
            </div>

            {showCheatSheet && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 max-h-96 overflow-y-auto">
                <QuickReferencePanel language={targetLang} />
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Key Vocabulary &amp; Chunks ({items.length})
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {item.term}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void speakLessonAudio(
                          item.term,
                          targetLang,
                          levelSpeechRate
                        )
                      }
                      aria-label={`Listen to ${item.term}`}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                    </button>
                  </div>
                  {item.romanization && (
                    <div className="text-xs text-slate-500">
                      {item.romanization}
                    </div>
                  )}
                  <div className="text-sm text-indigo-700 font-medium">
                    {item.translation}
                  </div>
                  <div className="text-xs text-slate-600 pt-1">
                    {item.example}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void goToStage('practice')}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <span>Start Practice</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Stage 3: Scaffolded Practice */}
      {activeStage === 'practice' &&
        (completedStats ? (
          <div className="space-y-4">
            <SessionSummaryCard
              title="Practice Complete!"
              subtitle="Great active recall. Next step: use these words aloud with your Live AI Teacher."
              stats={completedStats}
              backHref={`/course/${course.id}`}
            />
            <button
              type="button"
              onClick={() => void goToStage('speak')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Mic className="w-4 h-4" />
              <span>Continue to Live Teacher</span>
            </button>
          </div>
        ) : (
          <ExerciseRunner
            initialSession={initialSession}
            targetLanguage={targetLang}
            title={`${lesson.topic} · Practice`}
            exitHref={`/course/${course.id}`}
            onRecordAnswer={handleRecordAnswer}
            onComplete={handlePracticeComplete}
            onSpeakText={speakLessonAudio}
            defaultAudioRate={levelSpeechRate}
            voiceAvailableOverride={hdTtsReady ? true : undefined}
          />
        ))}

      {/* Stage 4: Live Teacher Roleplay */}
      {activeStage === 'speak' && (
        <div className="space-y-4">
          <LiveTeacherRoom
            geminiApiKey={geminiVoiceKey}
            ttsVoice={getProfileTtsVoice(activeProfile)}
            isOnline={isOnline}
            nativeLanguage={activeProfile.nativeLanguage}
            targetLanguage={targetLang}
            level={course.level}
            mode={teacherMode}
            onModeChange={setTeacherMode}
            topic={lesson.topic}
            vocabTerms={items.map((i) => i.term)}
            roleplayPrompt={lesson.roleplayPrompt}
          />

          <button
            type="button"
            onClick={() => void handleFinishV2Lesson()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Finish Lesson</span>
          </button>
        </div>
      )}
    </div>
  );
}
