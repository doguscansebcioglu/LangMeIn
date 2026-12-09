import { computeNextReview, getDueItems } from '../domain/spacedRepetition';
import type {
  AiProvider,
  Attempt,
  CachedAudioClip,
  CefrLevel,
  Course,
  Exercise,
  ExercisePayload,
  ExerciseType,
  GeneratedLesson,
  GrammarProgress,
  GrammarUnitStatus,
  LanguageCode,
  Lesson,
  LessonStage,
  Profile,
  TeacherNote,
  TeacherNoteCategory,
  VocabItem,
} from '../domain/types';

export const MAX_AUDIO_CACHE_ENTRIES = 200;
import type { LangMeInDB } from './database';
import { generateId } from '../utils/id';

export async function createProfile(
  db: LangMeInDB,
  input: { name: string; nativeLanguage: LanguageCode }
): Promise<Profile> {
  const profile: Profile = {
    id: generateId(),
    name: input.name.trim(),
    nativeLanguage: input.nativeLanguage,
    apiKey: null,
    createdAt: Date.now(),
  };
  await db.profiles.add(profile);
  return profile;
}

export async function listProfiles(db: LangMeInDB): Promise<Profile[]> {
  return db.profiles.orderBy('createdAt').toArray();
}

export async function getProfile(
  db: LangMeInDB,
  id: string
): Promise<Profile | undefined> {
  return db.profiles.get(id);
}

export async function updateProfileApiKey(
  db: LangMeInDB,
  profileId: string,
  apiKey: string | null
): Promise<void> {
  await db.profiles.update(profileId, { apiKey });
}

export async function updateProfileAiSettings(
  db: LangMeInDB,
  profileId: string,
  patch: {
    aiProvider?: AiProvider;
    apiKey?: string | null;
    openRouterApiKey?: string | null;
    openRouterModel?: string;
    geminiModel?: string;
    ttsEnabled?: boolean;
    ttsVoice?: string;
  }
): Promise<void> {
  await db.profiles.update(profileId, patch);
}

export async function deleteProfile(
  db: LangMeInDB,
  profileId: string
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.profiles,
      db.courses,
      db.lessons,
      db.items,
      db.exercises,
      db.attempts,
      db.grammarProgress,
      db.teacherNotes,
    ],
    async () => {
      const courses = await db.courses
        .where('profileId')
        .equals(profileId)
        .toArray();
      const courseIds = courses.map((c) => c.id);

      if (courseIds.length > 0) {
        const lessons = await db.lessons
          .where('courseId')
          .anyOf(courseIds)
          .toArray();
        const lessonIds = lessons.map((l) => l.id);

        const items = await db.items
          .where('courseId')
          .anyOf(courseIds)
          .toArray();
        const itemIds = items.map((i) => i.id);

        if (itemIds.length > 0) {
          await db.attempts.where('itemId').anyOf(itemIds).delete();
          await db.exercises.where('itemId').anyOf(itemIds).delete();
          await db.items.where('id').anyOf(itemIds).delete();
        }

        if (lessonIds.length > 0) {
          await db.lessons.where('id').anyOf(lessonIds).delete();
        }

        await db.grammarProgress.where('courseId').anyOf(courseIds).delete();
        await db.teacherNotes.where('courseId').anyOf(courseIds).delete();
        await db.courses.where('id').anyOf(courseIds).delete();
      }

      await db.profiles.delete(profileId);
    }
  );
}

export async function createCourse(
  db: LangMeInDB,
  input: {
    profileId: string;
    targetLanguage: LanguageCode;
    level: CefrLevel;
    placementDone: boolean;
  }
): Promise<Course> {
  const course: Course = {
    id: generateId(),
    profileId: input.profileId,
    targetLanguage: input.targetLanguage,
    level: input.level,
    placementDone: input.placementDone,
    createdAt: Date.now(),
  };
  await db.courses.add(course);
  return course;
}

export async function listCoursesForProfile(
  db: LangMeInDB,
  profileId: string
): Promise<Course[]> {
  const courses = await db.courses
    .where('profileId')
    .equals(profileId)
    .toArray();
  return courses.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getCourse(
  db: LangMeInDB,
  courseId: string
): Promise<Course | undefined> {
  return db.courses.get(courseId);
}

export async function updateCourseLevel(
  db: LangMeInDB,
  courseId: string,
  level: CefrLevel,
  placementDone?: boolean
): Promise<void> {
  const patch: Partial<Course> = { level };
  if (placementDone !== undefined) {
    patch.placementDone = placementDone;
  }
  await db.courses.update(courseId, patch);
}

export async function saveGeneratedLesson(
  db: LangMeInDB,
  input: {
    courseId: string;
    topic: string;
    level: CefrLevel;
    generated: GeneratedLesson;
  }
): Promise<{ lesson: Lesson; items: VocabItem[]; exercises: Exercise[] }> {
  const now = Date.now();
  const lessonId = generateId();
  const lesson: Lesson = {
    id: lessonId,
    courseId: input.courseId,
    topic: input.topic.trim(),
    level: input.level,
    status: 'in_progress',
    ...(input.generated.dialogue ? { stage: 'immerse' as const } : {}),
    ...(input.generated.dialogue ? { dialogue: input.generated.dialogue } : {}),
    ...(input.generated.teachingNotes
      ? { teachingNotes: input.generated.teachingNotes }
      : {}),
    ...(input.generated.roleplayPrompt
      ? { roleplayPrompt: input.generated.roleplayPrompt }
      : {}),
    createdAt: now,
  };

  const items: VocabItem[] = input.generated.items.map((item) => ({
    id: generateId(),
    courseId: input.courseId,
    lessonId,
    term: item.term,
    translation: item.translation,
    ...(item.romanization ? { romanization: item.romanization } : {}),
    example: item.example,
    mastery: 0,
    dueAt: null,
  }));

  const exercises: Exercise[] = input.generated.exercises.map((ex, idx) => ({
    id: generateId(),
    lessonId,
    itemId: items[ex.itemIndex].id,
    type: ex.type,
    payload: ex.payload,
    orderIndex: idx,
    createdAt: now + idx,
  }));

  await db.transaction(
    'rw',
    [db.lessons, db.items, db.exercises],
    async () => {
      await db.lessons.add(lesson);
      await db.items.bulkAdd(items);
      await db.exercises.bulkAdd(exercises);
    }
  );

  return { lesson, items, exercises };
}

export async function getInProgressLesson(
  db: LangMeInDB,
  courseId: string
): Promise<Lesson | null> {
  const lessons = await db.lessons
    .where('[courseId+status]')
    .equals([courseId, 'in_progress'])
    .toArray();
  if (lessons.length === 0) return null;
  lessons.sort((a, b) => b.createdAt - a.createdAt);
  return lessons[0];
}

export interface LessonBundle {
  lesson: Lesson;
  items: VocabItem[];
  exercises: Exercise[];
  answeredExerciseIds: Set<string>;
}

export async function getLessonBundle(
  db: LangMeInDB,
  lessonId: string
): Promise<LessonBundle | null> {
  const lesson = await db.lessons.get(lessonId);
  if (!lesson) return null;

  const [items, exercises] = await Promise.all([
    db.items.where('lessonId').equals(lessonId).toArray(),
    db.exercises.where('lessonId').equals(lessonId).toArray(),
  ]);

  exercises.sort(
    (a, b) => (a.orderIndex ?? a.createdAt) - (b.orderIndex ?? b.createdAt)
  );

  const exerciseIds = exercises.map((e) => e.id);
  const attempts =
    exerciseIds.length > 0
      ? await db.attempts.where('exerciseId').anyOf(exerciseIds).toArray()
      : [];

  return {
    lesson,
    items,
    exercises,
    answeredExerciseIds: new Set(attempts.map((a) => a.exerciseId)),
  };
}

export async function listLessonsForCourse(
  db: LangMeInDB,
  courseId: string
): Promise<Lesson[]> {
  const lessons = await db.lessons.where('courseId').equals(courseId).toArray();
  return lessons.sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateLessonStage(
  db: LangMeInDB,
  lessonId: string,
  stage: LessonStage
): Promise<void> {
  const patch: Partial<Lesson> = { stage };
  if (stage === 'completed') {
    patch.status = 'completed';
  }
  await db.lessons.update(lessonId, patch);
}

export async function markLessonCompleted(
  db: LangMeInDB,
  lessonId: string
): Promise<void> {
  await db.lessons.update(lessonId, { status: 'completed', stage: 'completed' });
}

export async function getCachedAudio(
  db: LangMeInDB,
  key: string
): Promise<CachedAudioClip | undefined> {
  return db.audioCache.get(key);
}

export async function putCachedAudio(
  db: LangMeInDB,
  clip: CachedAudioClip
): Promise<void> {
  await db.transaction('rw', [db.audioCache], async () => {
    await db.audioCache.put(clip);
    const total = await db.audioCache.count();
    if (total > MAX_AUDIO_CACHE_ENTRIES) {
      const overflow = total - MAX_AUDIO_CACHE_ENTRIES;
      const oldest = await db.audioCache
        .orderBy('createdAt')
        .limit(overflow)
        .toArray();
      if (oldest.length > 0) {
        await db.audioCache.bulkDelete(oldest.map((c) => c.key));
      }
    }
  });
}

export async function listGrammarProgressForCourse(
  db: LangMeInDB,
  courseId: string
): Promise<GrammarProgress[]> {
  return db.grammarProgress.where('courseId').equals(courseId).toArray();
}

export async function upsertGrammarProgress(
  db: LangMeInDB,
  input: {
    courseId: string;
    unitId: string;
    level: CefrLevel;
    status: GrammarUnitStatus;
    reason?: string;
    nowMs?: number;
  }
): Promise<GrammarProgress> {
  const id = `${input.courseId}:${input.unitId}`;
  const entry: GrammarProgress = {
    id,
    courseId: input.courseId,
    unitId: input.unitId,
    level: input.level,
    status: input.status,
    ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
    updatedAt: input.nowMs ?? Date.now(),
  };
  await db.grammarProgress.put(entry);
  return entry;
}

export async function listTeacherNotesForCourse(
  db: LangMeInDB,
  courseId: string
): Promise<TeacherNote[]> {
  const notes = await db.teacherNotes
    .where('courseId')
    .equals(courseId)
    .toArray();
  return notes.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addTeacherNote(
  db: LangMeInDB,
  input: {
    courseId: string;
    category: TeacherNoteCategory;
    content: string;
    unitId?: string;
    nowMs?: number;
  }
): Promise<TeacherNote> {
  const note: TeacherNote = {
    id: generateId(),
    courseId: input.courseId,
    category: input.category,
    content: input.content.trim(),
    ...(input.unitId ? { unitId: input.unitId } : {}),
    resolved: false,
    createdAt: input.nowMs ?? Date.now(),
  };
  await db.teacherNotes.add(note);
  return note;
}

export async function toggleTeacherNoteResolved(
  db: LangMeInDB,
  noteId: string,
  resolved: boolean
): Promise<void> {
  await db.teacherNotes.update(noteId, { resolved });
}

export async function deleteTeacherNote(
  db: LangMeInDB,
  noteId: string
): Promise<void> {
  await db.teacherNotes.delete(noteId);
}

export async function saveLiveVocabItem(
  db: LangMeInDB,
  courseId: string,
  input: {
    term: string;
    translation: string;
    example: string;
    romanization?: string;
  }
): Promise<VocabItem> {
  const now = Date.now();
  const course = await db.courses.get(courseId);
  const deckLessonId = `live-vocab-${courseId}`;
  const itemId = generateId();

  const item: VocabItem = {
    id: itemId,
    courseId,
    lessonId: deckLessonId,
    term: input.term.trim(),
    translation: input.translation.trim(),
    ...(input.romanization?.trim()
      ? { romanization: input.romanization.trim() }
      : {}),
    example: input.example.trim(),
    mastery: 0,
    dueAt: now,
  };

  const fallbackExercise: Exercise = {
    id: generateId(),
    lessonId: null,
    itemId,
    type: 'type_translation',
    payload: {
      type: 'type_translation',
      prompt: `Translate: "${item.translation}"`,
      direction: 'native_to_target',
      acceptedAnswers: [
        item.term,
        ...(item.romanization ? [item.romanization] : []),
      ],
      hint: `Example: ${item.example}`,
      explanation: `${item.term} = ${item.translation}`,
    },
    createdAt: now,
  };

  await db.transaction(
    'rw',
    [db.lessons, db.items, db.exercises],
    async () => {
      const existingDeck = await db.lessons.get(deckLessonId);
      if (!existingDeck) {
        await db.lessons.add({
          id: deckLessonId,
          courseId,
          topic: 'Live AI Teacher Notebook',
          level: course?.level ?? 'A1',
          status: 'completed',
          stage: 'completed',
          createdAt: now,
        });
      }
      await db.items.add(item);
      await db.exercises.add(fallbackExercise);
    }
  );

  return item;
}

export async function listItemsForCourse(
  db: LangMeInDB,
  courseId: string
): Promise<VocabItem[]> {
  return db.items.where('courseId').equals(courseId).toArray();
}

export async function getDueItemsForCourse(
  db: LangMeInDB,
  courseId: string,
  nowMs = Date.now(),
  limit = 20
): Promise<VocabItem[]> {
  const items = await listItemsForCourse(db, courseId);
  return getDueItems(items, nowMs, limit);
}

export async function getExercisesForItems(
  db: LangMeInDB,
  itemIds: readonly string[]
): Promise<Map<string, Exercise[]>> {
  const grouped = new Map<string, Exercise[]>();
  for (const id of itemIds) {
    grouped.set(id, []);
  }
  if (itemIds.length === 0) return grouped;

  const exercises = await db.exercises
    .where('itemId')
    .anyOf([...itemIds])
    .toArray();
  for (const ex of exercises) {
    const bucket = grouped.get(ex.itemId);
    if (bucket) {
      bucket.push(ex);
    }
  }
  return grouped;
}

export async function saveReviewExercises(
  db: LangMeInDB,
  entries: ReadonlyArray<{
    itemId: string;
    type: ExerciseType;
    payload: ExercisePayload;
  }>
): Promise<Exercise[]> {
  if (entries.length === 0) return [];
  const now = Date.now();
  const created: Exercise[] = entries.map((entry, idx) => ({
    id: generateId(),
    lessonId: null,
    itemId: entry.itemId,
    type: entry.type,
    payload: entry.payload,
    createdAt: now + idx,
  }));
  await db.exercises.bulkAdd(created);
  return created;
}

export async function recordAttemptAndUpdateItem(
  db: LangMeInDB,
  input: {
    exerciseId: string;
    itemId: string;
    exerciseType: ExerciseType;
    correct: boolean;
    hintUsed: boolean;
    shouldUpdateMastery: boolean;
    nowMs?: number;
  }
): Promise<void> {
  const now = input.nowMs ?? Date.now();
  const attempt: Attempt = {
    id: generateId(),
    exerciseId: input.exerciseId,
    itemId: input.itemId,
    correct: input.correct,
    hintUsed: input.hintUsed,
    answeredAt: now,
  };

  await db.transaction('rw', [db.attempts, db.items], async () => {
    await db.attempts.add(attempt);

    if (input.shouldUpdateMastery) {
      const item = await db.items.get(input.itemId);
      if (item) {
        const effectiveCorrect = input.correct && !input.hintUsed;
        const next = computeNextReview(item.mastery, effectiveCorrect, now);
        await db.items.update(input.itemId, {
          mastery: next.mastery,
          dueAt: next.dueAt,
          lastExerciseType: input.exerciseType,
        });
      }
    } else {
      await db.items.update(input.itemId, {
        lastExerciseType: input.exerciseType,
      });
    }
  });
}

export interface StudyActivitySummary {
  totalAttempts: number;
  attemptsToday: number;
  accuracyPct: number | null;
  streakDays: number;
}

function toLocalDayKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function getStudyActivitySummary(
  db: LangMeInDB,
  courseId: string,
  nowMs = Date.now()
): Promise<StudyActivitySummary> {
  const items = await listItemsForCourse(db, courseId);
  if (items.length === 0) {
    return {
      totalAttempts: 0,
      attemptsToday: 0,
      accuracyPct: null,
      streakDays: 0,
    };
  }

  const itemIds = items.map((i) => i.id);
  const attempts = await db.attempts.where('itemId').anyOf(itemIds).toArray();
  if (attempts.length === 0) {
    return {
      totalAttempts: 0,
      attemptsToday: 0,
      accuracyPct: null,
      streakDays: 0,
    };
  }

  const todayKey = toLocalDayKey(nowMs);
  const activeDays = new Set<string>();
  let attemptsToday = 0;
  let correctCount = 0;

  for (const a of attempts) {
    if (a.correct) correctCount += 1;
    const key = toLocalDayKey(a.answeredAt);
    activeDays.add(key);
    if (key === todayKey) attemptsToday += 1;
  }

  const DAY_MS = 24 * 60 * 60 * 1000;
  let cursorMs = activeDays.has(todayKey) ? nowMs : nowMs - DAY_MS;
  let streakDays = 0;
  while (activeDays.has(toLocalDayKey(cursorMs))) {
    streakDays += 1;
    cursorMs -= DAY_MS;
  }

  return {
    totalAttempts: attempts.length,
    attemptsToday,
    accuracyPct: Math.round((correctCount / attempts.length) * 100),
    streakDays,
  };
}
