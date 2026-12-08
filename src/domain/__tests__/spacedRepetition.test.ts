import { describe, expect, it } from 'vitest';
import {
  MASTERY_INTERVAL_DAYS,
  computeNextReview,
  getDueItems,
  pickExerciseForReview,
} from '../spacedRepetition';
import type { Exercise, VocabItem } from '../types';

const DAY_MS = 86_400_000;

function makeItem(overrides: Partial<VocabItem> = {}): VocabItem {
  return {
    id: overrides.id ?? 'item-1',
    courseId: 'course-1',
    lessonId: 'lesson-1',
    term: 'hola',
    translation: 'hello',
    example: 'Hola, amigo.',
    mastery: 0,
    dueAt: 1000,
    ...overrides,
  };
}

function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: overrides.id ?? 'ex-1',
    lessonId: 'lesson-1',
    itemId: 'item-1',
    type: overrides.type ?? 'multiple_choice',
    payload: {
      type: 'multiple_choice',
      prompt: 'Choose hello',
      options: ['hola', 'adios', 'gracias', 'agua'],
      correctIndex: 0,
      hint: 'Greeting',
      explanation: 'Hola means hello.',
    },
    createdAt: overrides.createdAt ?? 1000,
    ...overrides,
  };
}

describe('MASTERY_INTERVAL_DAYS', () => {
  it('matches [0, 1, 3, 7, 14, 30]', () => {
    expect(MASTERY_INTERVAL_DAYS).toEqual([0, 1, 3, 7, 14, 30]);
  });
});

describe('computeNextReview', () => {
  const now = 1_700_000_000_000;

  it('increments mastery by 1 up to 5 on effective correct answers and schedules exact day intervals', () => {
    expect(computeNextReview(0, true, now)).toEqual({ mastery: 1, dueAt: now + 1 * DAY_MS });
    expect(computeNextReview(1, true, now)).toEqual({ mastery: 2, dueAt: now + 3 * DAY_MS });
    expect(computeNextReview(2, true, now)).toEqual({ mastery: 3, dueAt: now + 7 * DAY_MS });
    expect(computeNextReview(3, true, now)).toEqual({ mastery: 4, dueAt: now + 14 * DAY_MS });
    expect(computeNextReview(4, true, now)).toEqual({ mastery: 5, dueAt: now + 30 * DAY_MS });
    expect(computeNextReview(5, true, now)).toEqual({ mastery: 5, dueAt: now + 30 * DAY_MS });
  });

  it('decrements mastery by 2 down to 0 on incorrect answers and schedules exact intervals', () => {
    expect(computeNextReview(5, false, now)).toEqual({ mastery: 3, dueAt: now + 7 * DAY_MS });
    expect(computeNextReview(3, false, now)).toEqual({ mastery: 1, dueAt: now + 1 * DAY_MS });
    expect(computeNextReview(1, false, now)).toEqual({ mastery: 0, dueAt: now });
    expect(computeNextReview(0, false, now)).toEqual({ mastery: 0, dueAt: now });
  });
});

describe('getDueItems', () => {
  it('excludes unintroduced items (dueAt === null) and future items, orders oldest due first, and caps at 20', () => {
    const now = 10_000;
    const items: VocabItem[] = [
      makeItem({ id: 'unintroduced', dueAt: null }),
      makeItem({ id: 'future', dueAt: now + 1 }),
      ...Array.from({ length: 25 }, (_, i) =>
        makeItem({
          id: `due-${String(25 - i).padStart(2, '0')}`,
          dueAt: now - i * 10,
        })
      ),
    ];

    const due = getDueItems(items, now);
    expect(due).toHaveLength(20);
    expect(due.some((item) => item.id === 'unintroduced')).toBe(false);
    expect(due.some((item) => item.id === 'future')).toBe(false);
    // Smallest dueAt comes first (now - 240 = due-01)
    expect(due[0].id).toBe('due-01');
    expect(due[19].id).toBe('due-20');
  });
});

describe('pickExerciseForReview', () => {
  it('prefers an exercise with a different type from lastExerciseType and newest createdAt', () => {
    const item = makeItem({ lastExerciseType: 'multiple_choice' });
    const exMcNew = makeExercise({ id: 'mc-new', type: 'multiple_choice', createdAt: 5000 });
    const exFillOld = makeExercise({ id: 'fill-old', type: 'fill_blank', createdAt: 1000 });
    const exTransNew = makeExercise({ id: 'trans-new', type: 'type_translation', createdAt: 3000 });

    const picked = pickExerciseForReview(item, [exMcNew, exFillOld, exTransNew]);
    expect(picked?.id).toBe('trans-new');
  });

  it('falls back to newest exercise if all exercises share lastExerciseType', () => {
    const item = makeItem({ lastExerciseType: 'multiple_choice' });
    const exOld = makeExercise({ id: 'mc-old', type: 'multiple_choice', createdAt: 1000 });
    const exNew = makeExercise({ id: 'mc-new', type: 'multiple_choice', createdAt: 4000 });

    expect(pickExerciseForReview(item, [exOld, exNew])?.id).toBe('mc-new');
  });

  it('returns null when item has no exercises', () => {
    expect(pickExerciseForReview(makeItem(), [])).toBeNull();
  });
});
