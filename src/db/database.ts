import Dexie, { type EntityTable } from 'dexie';
import type {
  Attempt,
  CachedAudioClip,
  Course,
  Exercise,
  GrammarProgress,
  Lesson,
  Profile,
  TeacherNote,
  VocabItem,
} from '../domain/types';

export class LangMeInDB extends Dexie {
  profiles!: EntityTable<Profile, 'id'>;
  courses!: EntityTable<Course, 'id'>;
  lessons!: EntityTable<Lesson, 'id'>;
  items!: EntityTable<VocabItem, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  attempts!: EntityTable<Attempt, 'id'>;
  audioCache!: EntityTable<CachedAudioClip, 'key'>;
  grammarProgress!: EntityTable<GrammarProgress, 'id'>;
  teacherNotes!: EntityTable<TeacherNote, 'id'>;

  constructor(name = 'LangMeInDB') {
    super(name);
    this.version(1).stores({
      profiles: 'id, createdAt',
      courses: 'id, profileId, [profileId+targetLanguage]',
      lessons: 'id, courseId, [courseId+status], createdAt',
      items: 'id, courseId, lessonId, [courseId+dueAt]',
      exercises: 'id, lessonId, itemId',
      attempts: 'id, exerciseId, itemId, answeredAt',
    });
    this.version(2).stores({
      profiles: 'id, createdAt',
      courses: 'id, profileId, [profileId+targetLanguage]',
      lessons: 'id, courseId, [courseId+status], createdAt',
      items: 'id, courseId, lessonId, [courseId+dueAt]',
      exercises: 'id, lessonId, itemId',
      attempts: 'id, exerciseId, itemId, answeredAt',
      audioCache: 'key, createdAt',
    });
    this.version(3).stores({
      profiles: 'id, createdAt',
      courses: 'id, profileId, [profileId+targetLanguage]',
      lessons: 'id, courseId, [courseId+status], createdAt',
      items: 'id, courseId, lessonId, [courseId+dueAt]',
      exercises: 'id, lessonId, itemId',
      attempts: 'id, exerciseId, itemId, answeredAt',
      audioCache: 'key, createdAt',
      grammarProgress: 'id, courseId, [courseId+level], updatedAt',
      teacherNotes: 'id, courseId, category, createdAt',
    });
  }
}

export function createDatabase(name: string): LangMeInDB {
  return new LangMeInDB(name);
}

export const db = createDatabase('LangMeInDB');
