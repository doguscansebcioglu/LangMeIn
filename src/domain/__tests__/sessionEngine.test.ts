import { describe, expect, it } from 'vitest';
import {
  advanceSession,
  createLessonSession,
  createReviewSession,
  isSessionComplete,
  submitSessionAnswer,
} from '../sessionEngine';
import type { Exercise, VocabItem } from '../types';

function makeItem(id: string, dueAt: number | null = null): VocabItem {
  return {
    id,
    courseId: 'c1',
    lessonId: 'l1',
    term: `term-${id}`,
    translation: `trans-${id}`,
    example: `ex-${id}`,
    mastery: 0,
    dueAt,
  };
}

function makeExercise(id: string, itemId: string, orderIndex: number): Exercise {
  return {
    id,
    lessonId: 'l1',
    itemId,
    type: 'multiple_choice',
    payload: {
      type: 'multiple_choice',
      prompt: `Prompt ${id}`,
      options: ['a', 'b', 'c', 'd'],
      correctIndex: 0,
      hint: 'Hint',
      explanation: 'Explanation',
    },
    orderIndex,
    createdAt: 1000 + orderIndex,
  };
}

describe('sessionEngine', () => {
  it('re-queues a wrong first answer ONCE at the end and does not re-queue or change mastery on the retry', () => {
    const item1 = makeItem('i1', 1000);
    const item2 = makeItem('i2', 1000);
    const ex1 = makeExercise('e1', 'i1', 0);
    const ex2 = makeExercise('e2', 'i2', 1);

    let state = createReviewSession([
      { item: item1, exercise: ex1 },
      { item: item2, exercise: ex2 },
    ]);
    expect(state.stats.totalUniqueItems).toBe(2);

    // First item answered wrong -> shouldUpdateMastery: true, requeued: true
    const r1 = submitSessionAnswer(state, { correct: false, hintUsed: false });
    expect(r1.shouldUpdateMastery).toBe(true);
    expect(r1.effectiveCorrect).toBe(false);
    expect(r1.requeued).toBe(true);
    expect(r1.nextState.queue).toHaveLength(3);
    expect(r1.nextState.queue[2].isRetry).toBe(true);
    expect(r1.nextState.queue[2].item.id).toBe('i1');
    expect(r1.nextState.stats.incorrectFirstTry).toBe(1);

    state = advanceSession(r1.nextState);

    // Second item answered right -> shouldUpdateMastery: true, not requeued
    const r2 = submitSessionAnswer(state, { correct: true, hintUsed: false });
    expect(r2.shouldUpdateMastery).toBe(true);
    expect(r2.effectiveCorrect).toBe(true);
    expect(r2.requeued).toBe(false);
    expect(r2.nextState.stats.correctFirstTry).toBe(1);

    state = advanceSession(r2.nextState);
    expect(isSessionComplete(state)).toBe(false);

    // Retry for item 1 answered wrong again -> shouldUpdateMastery: false, NOT requeued again
    const r3 = submitSessionAnswer(state, { correct: false, hintUsed: false });
    expect(r3.shouldUpdateMastery).toBe(false);
    expect(r3.requeued).toBe(false);
    expect(r3.nextState.queue).toHaveLength(3);

    state = advanceSession(r3.nextState);
    expect(isSessionComplete(state)).toBe(true);
  });

  it('treats hintUsed as effectiveCorrect: false, triggering penalty and single re-queue', () => {
    const item1 = makeItem('i1', 1000);
    const ex1 = makeExercise('e1', 'i1', 0);
    const state = createReviewSession([{ item: item1, exercise: ex1 }]);

    const res = submitSessionAnswer(state, { correct: true, hintUsed: true });
    expect(res.effectiveCorrect).toBe(false);
    expect(res.shouldUpdateMastery).toBe(true);
    expect(res.requeued).toBe(true);
    expect(res.nextState.stats.hintsUsed).toBe(1);
    expect(res.nextState.stats.incorrectFirstTry).toBe(1);
    expect(res.nextState.queue).toHaveLength(2);
  });

  it('scores only the first exercise for an item in a lesson when an item appears twice', () => {
    const item1 = makeItem('i1', null);
    const itemsById = new Map([['i1', item1]]);
    const ex1 = makeExercise('e1', 'i1', 0);
    const ex2 = makeExercise('e2', 'i1', 1);

    let state = createLessonSession([ex1, ex2], itemsById, new Set());
    expect(state.stats.totalUniqueItems).toBe(1);

    const r1 = submitSessionAnswer(state, { correct: true, hintUsed: false });
    expect(r1.shouldUpdateMastery).toBe(true);
    expect(r1.nextState.stats.correctFirstTry).toBe(1);

    state = advanceSession(r1.nextState);
    const r2 = submitSessionAnswer(state, { correct: false, hintUsed: false });
    expect(r2.shouldUpdateMastery).toBe(false);
    expect(r2.requeued).toBe(false);
  });

  it('resumes a lesson skipping already-answered exercises and does not double-score already-introduced items', () => {
    const item1 = makeItem('i1', 5000); // already introduced before quitting
    const item2 = makeItem('i2', null); // not reached yet
    const itemsById = new Map([
      ['i1', item1],
      ['i2', item2],
    ]);
    const ex1 = makeExercise('e1', 'i1', 0);
    const ex2 = makeExercise('e2', 'i1', 1);
    const ex3 = makeExercise('e3', 'i2', 2);

    let state = createLessonSession([ex3, ex1, ex2], itemsById, new Set(['e1']));
    expect(state.queue.map((s) => s.exercise.id)).toEqual(['e2', 'e3']);

    // e2 is for i1 which already had dueAt !== null -> should not re-score mastery
    const r1 = submitSessionAnswer(state, { correct: true, hintUsed: false });
    expect(r1.shouldUpdateMastery).toBe(false);

    state = advanceSession(r1.nextState);
    // e3 is for i2 (dueAt === null) -> should score mastery
    const r2 = submitSessionAnswer(state, { correct: true, hintUsed: false });
    expect(r2.shouldUpdateMastery).toBe(true);
  });
});
