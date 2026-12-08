import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type LangMeInDB } from '../database';
import {
  createCourse,
  createProfile,
  deleteProfile,
  getDueItemsForCourse,
  getExercisesForItems,
  getInProgressLesson,
  getLessonBundle,
  getProfile,
  listCoursesForProfile,
  listItemsForCourse,
  listProfiles,
  markLessonCompleted,
  recordAttemptAndUpdateItem,
  saveGeneratedLesson,
  saveReviewExercises,
  updateCourseLevel,
  updateProfileApiKey,
} from '../repository';
import type { GeneratedLesson } from '../../domain/types';

function makeGeneratedLesson(prefix = 'word'): GeneratedLesson {
  const items = Array.from({ length: 8 }, (_, i) => ({
    term: `${prefix}-${i}`,
    translation: `tr-${prefix}-${i}`,
    example: `Example ${prefix}-${i}`,
  }));
  const exercises = Array.from({ length: 10 }, (_, i) => ({
    itemIndex: i < 8 ? i : i - 8,
    type: 'multiple_choice' as const,
    payload: {
      type: 'multiple_choice' as const,
      prompt: `Pick ${prefix}-${i}`,
      options: ['a', 'b', 'c', 'd'] as [string, string, string, string],
      correctIndex: 0,
      hint: 'Hint',
      explanation: 'Exp',
    },
  }));
  return { items, exercises };
}

describe('repository', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-repo-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
  });

  it('creates profiles, updates API key, creates courses, and updates course level', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Dogus', nativeLanguage: 'tr' });
    expect(p.apiKey).toBeNull();
    expect(await listProfiles(db)).toHaveLength(1);

    await updateProfileApiKey(db, p.id, 'gem-key-123');
    expect((await getProfile(db, p.id))?.apiKey).toBe('gem-key-123');

    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'ja',
      level: 'A1',
      placementDone: false,
    });
    expect(await listCoursesForProfile(db, p.id)).toHaveLength(1);

    await updateCourseLevel(db, c.id, 'B1', true);
    const updatedCourses = await listCoursesForProfile(db, p.id);
    expect(updatedCourses[0].level).toBe('B1');
    expect(updatedCourses[0].placementDone).toBe(true);
  });

  it('saves generated lesson with unintroduced items (dueAt: null) and keeps unanswered items out of reviews', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Alex', nativeLanguage: 'en' });
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'es',
      level: 'A1',
      placementDone: true,
    });

    const saved = await saveGeneratedLesson(db, {
      courseId: c.id,
      topic: 'Food',
      level: 'A1',
      generated: makeGeneratedLesson('food'),
    });

    expect(saved.lesson.status).toBe('in_progress');
    expect(saved.items).toHaveLength(8);
    expect(saved.exercises).toHaveLength(10);
    expect(saved.items.every((item) => item.dueAt === null && item.mastery === 0)).toBe(true);

    const now = Date.now();
    // No items are due before first answer
    expect(await getDueItemsForCourse(db, c.id, now + 999_999_999)).toHaveLength(0);
    expect((await getInProgressLesson(db, c.id))?.id).toBe(saved.lesson.id);

    // Answer the first 3 exercises (0 wrong -> due now, 1 & 2 right -> due in 1 day)
    await recordAttemptAndUpdateItem(db, {
      exerciseId: saved.exercises[0].id,
      itemId: saved.items[0].id,
      exerciseType: 'multiple_choice',
      correct: false,
      hintUsed: false,
      shouldUpdateMastery: true,
      nowMs: now,
    });
    await recordAttemptAndUpdateItem(db, {
      exerciseId: saved.exercises[1].id,
      itemId: saved.items[1].id,
      exerciseType: 'multiple_choice',
      correct: true,
      hintUsed: false,
      shouldUpdateMastery: true,
      nowMs: now,
    });
    await recordAttemptAndUpdateItem(db, {
      exerciseId: saved.exercises[2].id,
      itemId: saved.items[2].id,
      exerciseType: 'multiple_choice',
      correct: true,
      hintUsed: false,
      shouldUpdateMastery: true,
      nowMs: now,
    });

    // Only item 0 is due now; items 3..7 still have dueAt: null
    const dueNow = await getDueItemsForCourse(db, c.id, now);
    expect(dueNow.map((i) => i.id)).toEqual([saved.items[0].id]);

    const allItems = await listItemsForCourse(db, c.id);
    expect(allItems.filter((i) => i.dueAt === null)).toHaveLength(5);

    const bundle = await getLessonBundle(db, saved.lesson.id);
    expect(bundle?.answeredExerciseIds).toEqual(
      new Set([saved.exercises[0].id, saved.exercises[1].id, saved.exercises[2].id])
    );

    await markLessonCompleted(db, saved.lesson.id);
    expect(await getInProgressLesson(db, c.id)).toBeNull();
  });

  it('saves review-generated exercises with lessonId null and retrieves them per item', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Alex', nativeLanguage: 'en' });
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'fr',
      level: 'A1',
      placementDone: true,
    });
    const saved = await saveGeneratedLesson(db, {
      courseId: c.id,
      topic: 'Basics',
      level: 'A1',
      generated: makeGeneratedLesson('fr'),
    });

    await saveReviewExercises(db, [
      {
        itemId: saved.items[0].id,
        type: 'type_translation',
        payload: {
          type: 'type_translation',
          prompt: 'Translate fr-0',
          direction: 'native_to_target',
          acceptedAnswers: ['fr-0'],
          hint: 'Hint',
          explanation: 'Exp',
        },
      },
    ]);

    const exMap = await getExercisesForItems(db, [saved.items[0].id]);
    const item0Exercises = exMap.get(saved.items[0].id) ?? [];
    expect(item0Exercises.some((e) => e.lessonId === null && e.type === 'type_translation')).toBe(
      true
    );
  });

  it('cascade-deletes a profile and all its child records without affecting sibling profiles', async () => {
    const db = freshDb();
    const p1 = await createProfile(db, { name: 'P1', nativeLanguage: 'en' });
    const p2 = await createProfile(db, { name: 'P2', nativeLanguage: 'tr' });

    const c1 = await createCourse(db, {
      profileId: p1.id,
      targetLanguage: 'de',
      level: 'A1',
      placementDone: true,
    });
    const c2 = await createCourse(db, {
      profileId: p2.id,
      targetLanguage: 'en',
      level: 'A2',
      placementDone: true,
    });

    const l1 = await saveGeneratedLesson(db, {
      courseId: c1.id,
      topic: 'T1',
      level: 'A1',
      generated: makeGeneratedLesson('p1'),
    });
    await saveGeneratedLesson(db, {
      courseId: c2.id,
      topic: 'T2',
      level: 'A2',
      generated: makeGeneratedLesson('p2'),
    });

    await recordAttemptAndUpdateItem(db, {
      exerciseId: l1.exercises[0].id,
      itemId: l1.items[0].id,
      exerciseType: 'multiple_choice',
      correct: true,
      hintUsed: false,
      shouldUpdateMastery: true,
      nowMs: Date.now(),
    });

    await deleteProfile(db, p1.id);

    expect((await listProfiles(db)).map((p) => p.id)).toEqual([p2.id]);
    expect(await db.courses.toArray()).toHaveLength(1);
    expect(await db.lessons.toArray()).toHaveLength(1);
    expect(await db.items.toArray()).toHaveLength(8);
    expect(await db.exercises.toArray()).toHaveLength(10);
    expect(await db.attempts.toArray()).toHaveLength(0);
  });
});
