import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ExerciseRunner,
  type ExerciseAnswerOutcome,
} from '../components/ExerciseRunner';
import { SessionSummaryCard } from '../components/SessionSummaryCard';
import { useApp } from '../context/AppContext';
import {
  getCourse,
  getDueItemsForCourse,
  getExercisesForItems,
  recordAttemptAndUpdateItem,
  saveReviewExercises,
} from '../db/repository';
import { getCefrSpeechProfile } from '../content/curriculumRegistry';
import { getActiveApiKey, getGeminiVoiceKey, isProfileTtsEnabled } from '../domain/aiConfig';
import { getLanguageInfo } from '../domain/languages';
import {
  createReviewSession,
  type SessionState,
  type SessionStats,
  type SessionStep,
} from '../domain/sessionEngine';
import { pickExerciseForReview } from '../domain/spacedRepetition';
import type { Course } from '../domain/types';

export function ReviewPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { db, aiService, activeProfile, isOnline, speakLessonAudio, setStorageError } =
    useApp();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [initialSession, setInitialSession] = useState<SessionState | null>(
    null
  );
  const [emptyDue, setEmptyDue] = useState(false);
  const [completedStats, setCompletedStats] = useState<SessionStats | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeProfile || !courseId) return;
    let cancelled = false;

    async function prepareReview() {
      setLoading(true);
      try {
        const foundCourse = await getCourse(db, courseId!);
        if (cancelled) return;
        if (!foundCourse || foundCourse.profileId !== activeProfile!.id) {
          navigate('/', { replace: true });
          return;
        }
        setCourse(foundCourse);

        const dueItems = await getDueItemsForCourse(
          db,
          foundCourse.id,
          Date.now(),
          20
        );
        if (cancelled) return;

        if (dueItems.length === 0) {
          setEmptyDue(true);
          setLoading(false);
          return;
        }

        // Try generating fresh exercises when online with a valid key; fall back silently on any failure.
        const activeKey = getActiveApiKey(activeProfile);
        if (isOnline && activeKey) {
          try {
            const fresh = await aiService.generateReviewExercises(
              activeKey,
              {
                nativeLanguage: activeProfile!.nativeLanguage,
                targetLanguage: foundCourse.targetLanguage,
                level: foundCourse.level,
                items: dueItems.map((item) => ({
                  itemId: item.id,
                  term: item.term,
                  translation: item.translation,
                  romanization: item.romanization,
                  example: item.example,
                  lastExerciseType: item.lastExerciseType,
                })),
              }
            );
            if (!cancelled && fresh.length > 0) {
              await saveReviewExercises(db, fresh);
            }
          } catch {
            // Silent fallback to stored exercises
          }
        }

        if (cancelled) return;

        const exercisesByItem = await getExercisesForItems(
          db,
          dueItems.map((i) => i.id)
        );
        if (cancelled) return;

        const steps = dueItems
          .map((item) => {
            const picked = pickExerciseForReview(
              item,
              exercisesByItem.get(item.id) ?? []
            );
            return picked ? { item, exercise: picked } : null;
          })
          .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

        if (steps.length === 0) {
          setEmptyDue(true);
        } else {
          setInitialSession(createReviewSession(steps));
        }
      } catch (err) {
        if (!cancelled) {
          setStorageError(
            err instanceof Error ? err.message : 'Could not load review session.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void prepareReview();
    return () => {
      cancelled = true;
    };
  }, [db, aiService, activeProfile, courseId, isOnline, navigate, setStorageError]);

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
        err instanceof Error ? err.message : 'Failed to save review progress.'
      );
    }
  }

  if (loading) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <RefreshCw className="w-8 h-8 text-emerald-600 mx-auto animate-spin" />
        <p className="font-medium text-slate-800">
          Preparing your review session...
        </p>
      </div>
    );
  }

  if (!course || !activeProfile) return null;

  if (emptyDue) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
        <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900">All caught up!</h1>
        <p className="text-sm text-slate-600">
          No words are due for review right now.
        </p>
        <Link
          to={`/course/${course.id}`}
          className="inline-flex rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"
        >
          Back to course
        </Link>
      </div>
    );
  }

  if (completedStats) {
    return (
      <SessionSummaryCard
        title="Review Complete!"
        subtitle={`${getLanguageInfo(course.targetLanguage).name} spaced-repetition review`}
        stats={completedStats}
        backHref={`/course/${course.id}`}
      />
    );
  }

  if (!initialSession) return null;

  const hdTtsReady = Boolean(
    getGeminiVoiceKey(activeProfile) &&
      isProfileTtsEnabled(activeProfile) &&
      isOnline
  );

  const levelSpeechRate = getCefrSpeechProfile(course.level).defaultAudioRate;

  return (
    <ExerciseRunner
      initialSession={initialSession}
      targetLanguage={course.targetLanguage}
      nativeLanguage={activeProfile.nativeLanguage}
      title={`${getLanguageInfo(course.targetLanguage).name} Review`}
      exitHref={`/course/${course.id}`}
      onRecordAnswer={handleRecordAnswer}
      onComplete={(stats) => setCompletedStats(stats)}
      onSpeakText={speakLessonAudio}
      defaultAudioRate={levelSpeechRate}
      voiceAvailableOverride={hdTtsReady ? true : undefined}
    />
  );
}
