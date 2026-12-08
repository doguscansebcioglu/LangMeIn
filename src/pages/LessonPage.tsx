import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ExerciseRunner,
  type ExerciseAnswerOutcome,
} from '../components/ExerciseRunner';
import { SessionSummaryCard } from '../components/SessionSummaryCard';
import { useApp } from '../context/AppContext';
import {
  getCourse,
  getLessonBundle,
  markLessonCompleted,
  recordAttemptAndUpdateItem,
} from '../db/repository';
import {
  createLessonSession,
  type SessionState,
  type SessionStats,
  type SessionStep,
} from '../domain/sessionEngine';
import type { Course, Lesson } from '../domain/types';

export function LessonPage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const { db, setStorageError } = useApp();
  const navigate = useNavigate();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [initialSession, setInitialSession] = useState<SessionState | null>(
    null
  );
  const [completedStats, setCompletedStats] = useState<SessionStats | null>(
    null
  );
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

        setLesson(bundle.lesson);
        setCourse(foundCourse);
        setInitialSession(session);

        if (session.queue.length === 0) {
          await markLessonCompleted(db, bundle.lesson.id);
          if (!cancelled) {
            setCompletedStats(session.stats);
          }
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

  async function handleComplete(stats: SessionStats) {
    if (lesson) {
      try {
        await markLessonCompleted(db, lesson.id);
      } catch (err) {
        setStorageError(
          err instanceof Error ? err.message : 'Failed to finalize lesson.'
        );
      }
    }
    setCompletedStats(stats);
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Loading lesson...
      </div>
    );
  }

  if (!lesson || !course || !initialSession) {
    return null;
  }

  if (completedStats) {
    return (
      <SessionSummaryCard
        title="Lesson Complete!"
        subtitle={`${lesson.topic} (${lesson.level})`}
        stats={completedStats}
        backHref={`/course/${course.id}`}
      />
    );
  }

  return (
    <ExerciseRunner
      initialSession={initialSession}
      targetLanguage={course.targetLanguage}
      title={`${lesson.topic} (${lesson.level})`}
      exitHref={`/course/${course.id}`}
      onRecordAnswer={handleRecordAnswer}
      onComplete={handleComplete}
    />
  );
}
