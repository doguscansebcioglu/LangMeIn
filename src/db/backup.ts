import { ProfileBackupSchema, type ProfileBackup } from '../domain/schemas';
import type {
  Attempt,
  Course,
  Exercise,
  GrammarProgress,
  Lesson,
  Profile,
  TeacherNote,
  VocabItem,
} from '../domain/types';
import type { LangMeInDB } from './database';
import { generateId } from '../utils/id';

export async function exportProfileBackup(
  db: LangMeInDB,
  profileId: string
): Promise<ProfileBackup> {
  const profile = await db.profiles.get(profileId);
  if (!profile) {
    throw new Error('Profile not found.');
  }

  const courses = await db.courses
    .where('profileId')
    .equals(profileId)
    .toArray();
  const courseIds = courses.map((c) => c.id);

  const lessons =
    courseIds.length > 0
      ? await db.lessons.where('courseId').anyOf(courseIds).toArray()
      : [];
  const items =
    courseIds.length > 0
      ? await db.items.where('courseId').anyOf(courseIds).toArray()
      : [];

  const itemIds = items.map((i) => i.id);
  const exercises =
    itemIds.length > 0
      ? await db.exercises.where('itemId').anyOf(itemIds).toArray()
      : [];
  const attempts =
    itemIds.length > 0
      ? await db.attempts.where('itemId').anyOf(itemIds).toArray()
      : [];
  const grammarProgress =
    courseIds.length > 0
      ? await db.grammarProgress.where('courseId').anyOf(courseIds).toArray()
      : [];
  const teacherNotes =
    courseIds.length > 0
      ? await db.teacherNotes.where('courseId').anyOf(courseIds).toArray()
      : [];

  return {
    formatVersion: 1,
    exportedAt: Date.now(),
    profile: {
      id: profile.id,
      name: profile.name,
      nativeLanguage: profile.nativeLanguage,
      createdAt: profile.createdAt,
    },
    courses,
    lessons,
    items,
    exercises,
    attempts,
    grammarProgress,
    teacherNotes,
  };
}

export async function importProfileBackup(
  db: LangMeInDB,
  rawJson: string
): Promise<Profile> {
  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid backup file: could not parse JSON.');
  }

  const validation = ProfileBackupSchema.safeParse(parsedRaw);
  if (!validation.success) {
    const firstIssue = validation.error.issues[0];
    const detail = firstIssue
      ? `${firstIssue.path.join('.') || 'backup'}: ${firstIssue.message}`
      : 'invalid backup structure';
    throw new Error(`Invalid backup file (${detail}).`);
  }

  const backup = validation.data;
  const newProfileId = generateId();
  const courseIdMap = new Map<string, string>();
  const lessonIdMap = new Map<string, string>();
  const itemIdMap = new Map<string, string>();
  const exerciseIdMap = new Map<string, string>();

  const newProfile: Profile = {
    id: newProfileId,
    name: backup.profile.name,
    nativeLanguage: backup.profile.nativeLanguage,
    apiKey: null,
    openRouterApiKey: null,
    aiProvider: 'gemini',
    createdAt: backup.profile.createdAt,
  };

  const newCourses: Course[] = backup.courses.map((course) => {
    const id = generateId();
    courseIdMap.set(course.id, id);
    return {
      ...course,
      id,
      profileId: newProfileId,
    };
  });

  const newLessons: Lesson[] = backup.lessons.map((lesson) => {
    const id = generateId();
    lessonIdMap.set(lesson.id, id);
    return {
      ...lesson,
      id,
      courseId: courseIdMap.get(lesson.courseId)!,
    };
  });

  const newItems: VocabItem[] = backup.items.map((item) => {
    const id = generateId();
    itemIdMap.set(item.id, id);
    return {
      ...item,
      id,
      courseId: courseIdMap.get(item.courseId)!,
      lessonId: lessonIdMap.get(item.lessonId)!,
    };
  });

  const newExercises: Exercise[] = backup.exercises.map((exercise) => {
    const id = generateId();
    exerciseIdMap.set(exercise.id, id);
    return {
      ...exercise,
      id,
      lessonId:
        exercise.lessonId === null
          ? null
          : (lessonIdMap.get(exercise.lessonId) ?? null),
      itemId: itemIdMap.get(exercise.itemId)!,
    };
  });

  const newAttempts: Attempt[] = backup.attempts.map((attempt) => ({
    ...attempt,
    id: generateId(),
    exerciseId: exerciseIdMap.get(attempt.exerciseId)!,
    itemId: itemIdMap.get(attempt.itemId)!,
  }));

  const newGrammarProgress: GrammarProgress[] = (
    backup.grammarProgress ?? []
  )
    .filter((gp) => courseIdMap.has(gp.courseId))
    .map((gp) => {
      const mappedCourseId = courseIdMap.get(gp.courseId)!;
      return {
        ...gp,
        id: `${mappedCourseId}:${gp.unitId}`,
        courseId: mappedCourseId,
      };
    });

  const newTeacherNotes: TeacherNote[] = (backup.teacherNotes ?? [])
    .filter((note) => courseIdMap.has(note.courseId))
    .map((note) => ({
      ...note,
      id: generateId(),
      courseId: courseIdMap.get(note.courseId)!,
    }));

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
      await db.profiles.add(newProfile);
      if (newCourses.length > 0) await db.courses.bulkAdd(newCourses);
      if (newLessons.length > 0) await db.lessons.bulkAdd(newLessons);
      if (newItems.length > 0) await db.items.bulkAdd(newItems);
      if (newExercises.length > 0) await db.exercises.bulkAdd(newExercises);
      if (newAttempts.length > 0) await db.attempts.bulkAdd(newAttempts);
      if (newGrammarProgress.length > 0)
        await db.grammarProgress.bulkAdd(newGrammarProgress);
      if (newTeacherNotes.length > 0)
        await db.teacherNotes.bulkAdd(newTeacherNotes);
    }
  );

  return newProfile;
}
