import Dexie, { type EntityTable } from 'dexie';
import type {
  Attempt,
  Course,
  Exercise,
  Lesson,
  Profile,
  VocabItem,
} from '../domain/types';

export class LangMeInDB extends Dexie {
  profiles!: EntityTable<Profile, 'id'>;
  courses!: EntityTable<Course, 'id'>;
  lessons!: EntityTable<Lesson, 'id'>;
  items!: EntityTable<VocabItem, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  attempts!: EntityTable<Attempt, 'id'>;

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
  }
}

export function createDatabase(name: string): LangMeInDB {
  return new LangMeInDB(name);
}

export const db = createDatabase('LangMeInDB');
