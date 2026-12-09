import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type LangMeInDB } from '../database';
import {
  MAX_AUDIO_CACHE_ENTRIES,
  addTeacherNote,
  createCourse,
  createProfile,
  deleteProfile,
  deleteTeacherNote,
  getCachedAudio,
  getDueItemsForCourse,
  getExercisesForItems,
  getInProgressLesson,
  getLessonBundle,
  getProfile,
  getStudyActivitySummary,
  listCoursesForProfile,
  listGrammarProgressForCourse,
  listItemsForCourse,
  listLessonsForCourse,
  listProfiles,
  listTeacherNotesForCourse,
  markLessonCompleted,
  putCachedAudio,
  recordAttemptAndUpdateItem,
  saveGeneratedLesson,
  saveLiveVocabItem,
  saveReviewExercises,
  toggleTeacherNoteResolved,
  updateCourseLevel,
  updateLessonStage,
  updateProfileAiSettings,
  updateProfileApiKey,
  upsertGrammarProgress,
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

  it('tracks v2 lesson stage, lists lessons newest-first, and updates profile Gemini/TTS preferences', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Leo', nativeLanguage: 'en' });
    await updateProfileAiSettings(db, p.id, {
      geminiModel: 'gemini-3.5-flash-lite',
      ttsEnabled: false,
      ttsVoice: 'Kore',
    });
    const updatedProfile = await getProfile(db, p.id);
    expect(updatedProfile?.geminiModel).toBe('gemini-3.5-flash-lite');
    expect(updatedProfile?.ttsEnabled).toBe(false);
    expect(updatedProfile?.ttsVoice).toBe('Kore');

    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'es',
      level: 'A2',
      placementDone: true,
    });

    const v2Gen: GeneratedLesson = {
      ...makeGeneratedLesson('es'),
      dialogue: {
        title: 'Cafe',
        setting: 'Ordering coffee',
        lines: [
          { speaker: 'A', text: 'Hola', translation: 'Hello' },
          { speaker: 'B', text: 'Buenos dias', translation: 'Good morning' },
          { speaker: 'A', text: 'Un cafe', translation: 'A coffee' },
        ],
      },
      teachingNotes: {
        overview: 'Polite cafe expressions.',
        patterns: [{ title: 'Un cafe', explanation: 'Article + noun', example: 'Un cafe' }],
        culturalTip: 'Greet first.',
      },
      roleplayPrompt: {
        scenario: 'Ordering coffee',
        teacherRole: 'Barista',
        learnerGoal: 'Order politely',
      },
    };

    const saved = await saveGeneratedLesson(db, {
      courseId: c.id,
      topic: 'Cafe',
      level: 'A2',
      generated: v2Gen,
    });
    expect(saved.lesson.stage).toBe('immerse');
    expect(saved.lesson.dialogue?.title).toBe('Cafe');

    await updateLessonStage(db, saved.lesson.id, 'speak');
    let bundle = await getLessonBundle(db, saved.lesson.id);
    expect(bundle?.lesson.stage).toBe('speak');
    expect(bundle?.lesson.status).toBe('in_progress');

    await updateLessonStage(db, saved.lesson.id, 'completed');
    bundle = await getLessonBundle(db, saved.lesson.id);
    expect(bundle?.lesson.stage).toBe('completed');
    expect(bundle?.lesson.status).toBe('completed');

    const list = await listLessonsForCourse(db, c.id);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(saved.lesson.id);
  });

  it('caches audio clips in Dexie v2 audioCache and evicts oldest FIFO past 200 entries', async () => {
    const db = freshDb();
    expect(MAX_AUDIO_CACHE_ENTRIES).toBe(200);

    for (let i = 0; i < 205; i += 1) {
      await putCachedAudio(db, {
        key: `es:Sulafat:word-${i}`,
        mimeType: 'audio/wav',
        base64Data: `data-${i}`,
        createdAt: 1000 + i,
      });
    }

    expect(await db.audioCache.count()).toBe(200);
    expect(await getCachedAudio(db, 'es:Sulafat:word-0')).toBeUndefined();
    expect(await getCachedAudio(db, 'es:Sulafat:word-4')).toBeUndefined();
    expect((await getCachedAudio(db, 'es:Sulafat:word-5'))?.base64Data).toBe('data-5');
    expect((await getCachedAudio(db, 'es:Sulafat:word-204'))?.base64Data).toBe('data-204');
  });

  it('persists Live Teacher grammarProgress, teacherNotes, and live SRS vocabulary cleanly', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Ece', nativeLanguage: 'tr' });
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'de',
      level: 'A2',
      placementDone: true,
    });

    await upsertGrammarProgress(db, {
      courseId: c.id,
      unitId: 'de-a2-dativ-case',
      level: 'A2',
      status: 'deferred',
      reason: 'Need a fresh round on plural -n',
    });
    const progress = await listGrammarProgressForCourse(db, c.id);
    expect(progress).toHaveLength(1);
    expect(progress[0].status).toBe('deferred');
    expect(progress[0].reason).toContain('plural');

    const note = await addTeacherNote(db, {
      courseId: c.id,
      category: 'mistake',
      content: 'Uses "Ich bin kalt" instead of Dativ "Mir ist kalt".',
      unitId: 'de-a2-dativ-case',
    });
    await toggleTeacherNoteResolved(db, note.id, true);
    let notes = await listTeacherNotesForCourse(db, c.id);
    expect(notes).toHaveLength(1);
    expect(notes[0].resolved).toBe(true);

    const savedWord = await saveLiveVocabItem(db, c.id, {
      term: 'außerdem',
      translation: 'ayrıca / dahası',
      example: 'Außerdem regnet es heute.',
    });
    const items = await listItemsForCourse(db, c.id);
    expect(items.some((i) => i.id === savedWord.id && i.dueAt !== null)).toBe(true);

    await deleteTeacherNote(db, note.id);
    notes = await listTeacherNotesForCourse(db, c.id);
    expect(notes).toHaveLength(0);
  });

  it('computes study streak days, attempts today, and overall accuracy from attempts', async () => {
    const db = freshDb();
    const p = await createProfile(db, { name: 'Mert', nativeLanguage: 'tr' });
    const c = await createCourse(db, {
      profileId: p.id,
      targetLanguage: 'en',
      level: 'B1',
      placementDone: true,
    });
    const saved = await saveGeneratedLesson(db, {
      courseId: c.id,
      topic: 'Travel',
      level: 'B1',
      generated: makeGeneratedLesson('trv'),
    });

    const dayMs = 24 * 60 * 60 * 1000;
    const now = new Date(2026, 5, 10, 14, 0, 0).getTime();

    await recordAttemptAndUpdateItem(db, {
      exerciseId: saved.exercises[0].id,
      itemId: saved.items[0].id,
      exerciseType: 'multiple_choice',
      correct: true,
      hintUsed: false,
      shouldUpdateMastery: true,
      nowMs: now - 2 * dayMs,
    });
    await recordAttemptAndUpdateItem(db, {
      exerciseId: saved.exercises[1].id,
      itemId: saved.items[1].id,
      exerciseType: 'multiple_choice',
      correct: false,
      hintUsed: false,
      shouldUpdateMastery: true,
      nowMs: now - dayMs,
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
    await recordAttemptAndUpdateItem(db, {
      exerciseId: saved.exercises[3].id,
      itemId: saved.items[3].id,
      exerciseType: 'multiple_choice',
      correct: true,
      hintUsed: false,
      shouldUpdateMastery: true,
      nowMs: now - 1000,
    });

    const summary = await getStudyActivitySummary(db, c.id, now);
    expect(summary).toEqual({
      totalAttempts: 4,
      attemptsToday: 2,
      accuracyPct: 75,
      streakDays: 3,
    });
  });
});
