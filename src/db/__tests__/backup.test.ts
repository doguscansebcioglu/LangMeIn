import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type LangMeInDB } from '../database';
import { exportProfileBackup, importProfileBackup } from '../backup';
import {
  addTeacherNote,
  createCourse,
  createProfile,
  listCoursesForProfile,
  listGrammarProgressForCourse,
  listItemsForCourse,
  listProfiles,
  listTeacherNotesForCourse,
  recordAttemptAndUpdateItem,
  saveGeneratedLesson,
  saveReviewExercises,
  updateProfileAiSettings,
  updateProfileApiKey,
  upsertGrammarProgress,
} from '../repository';
import type { GeneratedLesson } from '../../domain/types';

function makeGeneratedLesson(): GeneratedLesson {
  return {
    items: Array.from({ length: 8 }, (_, i) => ({
      term: `term-${i}`,
      translation: `trans-${i}`,
      example: `Example ${i}.`,
    })),
    exercises: Array.from({ length: 10 }, (_, i) => ({
      itemIndex: i < 8 ? i : i - 8,
      type: 'multiple_choice' as const,
      payload: {
        type: 'multiple_choice' as const,
        prompt: `Prompt ${i}`,
        options: ['a', 'b', 'c', 'd'] as [string, string, string, string],
        correctIndex: 0,
        hint: 'Hint',
        explanation: 'Explanation',
      },
    })),
  };
}

describe('backup export and import', () => {
  const dbs: LangMeInDB[] = [];

  function freshDb() {
    const db = createDatabase(`test-backup-${crypto.randomUUID()}`);
    dbs.push(db);
    return db;
  }

  afterEach(async () => {
    await Promise.all(dbs.map((db) => db.delete()));
    dbs.length = 0;
  });

  it('exports without apiKey and imports into the same DB as a brand-new re-keyed profile without overwriting', async () => {
    const db = freshDb();
    const original = await createProfile(db, {
      name: 'Dogus',
      nativeLanguage: 'tr',
    });
    await updateProfileApiKey(db, original.id, 'SUPER_SECRET_KEY_DO_NOT_EXPORT');
    await updateProfileAiSettings(db, original.id, {
      aiProvider: 'openrouter',
      openRouterApiKey: 'OR_SECRET_DO_NOT_EXPORT',
      openRouterModel: 'openrouter/auto',
    });

    const course = await createCourse(db, {
      profileId: original.id,
      targetLanguage: 'de',
      level: 'B1',
      placementDone: true,
    });
    const lesson = await saveGeneratedLesson(db, {
      courseId: course.id,
      topic: 'Travel',
      level: 'B1',
      generated: makeGeneratedLesson(),
    });

    const now = 1_700_000_000_000;
    await recordAttemptAndUpdateItem(db, {
      exerciseId: lesson.exercises[0].id,
      itemId: lesson.items[0].id,
      exerciseType: 'multiple_choice',
      correct: true,
      hintUsed: false,
      shouldUpdateMastery: true,
      nowMs: now,
    });

    // Also include a review-generated exercise (lessonId: null)
    await saveReviewExercises(db, [
      {
        itemId: lesson.items[0].id,
        type: 'type_translation',
        payload: {
          type: 'type_translation',
          prompt: 'Translate term-0',
          direction: 'native_to_target',
          acceptedAnswers: ['term-0'],
          hint: 'Hint',
          explanation: 'Exp',
        },
      },
    ]);

    await upsertGrammarProgress(db, {
      courseId: course.id,
      unitId: 'de-b1-two-way-prepositions',
      level: 'B1',
      status: 'mastered',
    });
    await addTeacherNote(db, {
      courseId: course.id,
      category: 'mistake',
      content: 'Watch Dativ after mit',
      unitId: 'de-a2-dativ-case',
    });

    const backup = await exportProfileBackup(db, original.id);
    const json = JSON.stringify(backup);

    expect(json).not.toContain('SUPER_SECRET_KEY_DO_NOT_EXPORT');
    expect(json).not.toContain('OR_SECRET_DO_NOT_EXPORT');
    expect(json).not.toContain('apiKey');
    expect(json).not.toContain('openRouterApiKey');
    expect(backup.formatVersion).toBe(1);
    expect(backup.exercises).toHaveLength(11);
    expect(backup.attempts).toHaveLength(1);

    // Import into the SAME database
    const imported = await importProfileBackup(db, json);

    expect(imported.id).not.toBe(original.id);
    expect(imported.name).toBe('Dogus');
    expect(imported.apiKey).toBeNull();
    expect(imported.openRouterApiKey).toBeNull();

    const allProfiles = await listProfiles(db);
    expect(allProfiles).toHaveLength(2);
    expect(allProfiles.find((p) => p.id === original.id)?.apiKey).toBe(
      'SUPER_SECRET_KEY_DO_NOT_EXPORT'
    );

    const importedCourses = await listCoursesForProfile(db, imported.id);
    expect(importedCourses).toHaveLength(1);
    expect(importedCourses[0].id).not.toBe(course.id);
    expect(importedCourses[0].level).toBe('B1');

    const importedItems = await listItemsForCourse(db, importedCourses[0].id);
    expect(importedItems).toHaveLength(8);
    const term0 = importedItems.find((i) => i.term === 'term-0');
    expect(term0?.mastery).toBe(1);
    expect(term0?.dueAt).toBe(now + 86_400_000);
    expect(await db.exercises.toArray()).toHaveLength(22);
    expect(await db.attempts.toArray()).toHaveLength(2);
    expect(await db.audioCache.count()).toBe(0);

    const importedProgress = await listGrammarProgressForCourse(
      db,
      importedCourses[0].id
    );
    expect(importedProgress).toHaveLength(1);
    expect(importedProgress[0].status).toBe('mastered');
    const importedNotes = await listTeacherNotesForCourse(
      db,
      importedCourses[0].id
    );
    expect(importedNotes).toHaveLength(1);
    expect(importedNotes[0].content).toBe('Watch Dativ after mit');
  });

  it('rejects corrupt JSON and unsupported formatVersion without modifying the database', async () => {
    const db = freshDb();
    await createProfile(db, { name: 'Existing', nativeLanguage: 'en' });

    await expect(importProfileBackup(db, '{bad json')).rejects.toThrow();
    await expect(
      importProfileBackup(
        db,
        JSON.stringify({
          formatVersion: 99,
          exportedAt: 1,
          profile: { id: 'p', name: 'X', nativeLanguage: 'en', createdAt: 1 },
          courses: [],
          lessons: [],
          items: [],
          exercises: [],
          attempts: [],
        })
      )
    ).rejects.toThrow();

    expect(await listProfiles(db)).toHaveLength(1);
  });
});
