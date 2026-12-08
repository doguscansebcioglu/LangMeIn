import type { Exercise, VocabItem } from './types';

export interface SessionStep {
  exercise: Exercise;
  item: VocabItem;
  isRetry: boolean;
}

export interface SessionStats {
  totalUniqueItems: number;
  correctFirstTry: number;
  incorrectFirstTry: number;
  hintsUsed: number;
}

export interface SessionState {
  mode: 'lesson' | 'review';
  queue: SessionStep[];
  currentIndex: number;
  scoredItemIds: string[];
  requeuedItemIds: string[];
  stats: SessionStats;
}

export function createLessonSession(
  exercises: readonly Exercise[],
  itemsById: ReadonlyMap<string, VocabItem>,
  answeredExerciseIds: ReadonlySet<string>
): SessionState {
  const sorted = [...exercises].sort(
    (a, b) => (a.orderIndex ?? a.createdAt) - (b.orderIndex ?? b.createdAt)
  );

  const queue: SessionStep[] = [];
  for (const exercise of sorted) {
    if (answeredExerciseIds.has(exercise.id)) {
      continue;
    }
    const item = itemsById.get(exercise.itemId);
    if (!item) {
      continue;
    }
    queue.push({ exercise, item, isRetry: false });
  }

  const scoredItemIds: string[] = [];
  for (const item of itemsById.values()) {
    if (item.dueAt !== null) {
      scoredItemIds.push(item.id);
    }
  }

  const totalUniqueItems = new Set(queue.map((step) => step.item.id)).size;

  return {
    mode: 'lesson',
    queue,
    currentIndex: 0,
    scoredItemIds,
    requeuedItemIds: [],
    stats: {
      totalUniqueItems,
      correctFirstTry: 0,
      incorrectFirstTry: 0,
      hintsUsed: 0,
    },
  };
}

export function createReviewSession(
  steps: ReadonlyArray<{ item: VocabItem; exercise: Exercise }>
): SessionState {
  const queue: SessionStep[] = steps.map(({ item, exercise }) => ({
    item,
    exercise,
    isRetry: false,
  }));

  return {
    mode: 'review',
    queue,
    currentIndex: 0,
    scoredItemIds: [],
    requeuedItemIds: [],
    stats: {
      totalUniqueItems: new Set(queue.map((step) => step.item.id)).size,
      correctFirstTry: 0,
      incorrectFirstTry: 0,
      hintsUsed: 0,
    },
  };
}

export function submitSessionAnswer(
  state: SessionState,
  outcome: { correct: boolean; hintUsed: boolean }
): {
  nextState: SessionState;
  shouldUpdateMastery: boolean;
  effectiveCorrect: boolean;
  requeued: boolean;
} {
  const step = state.queue[state.currentIndex];
  if (!step) {
    return {
      nextState: state,
      shouldUpdateMastery: false,
      effectiveCorrect: false,
      requeued: false,
    };
  }

  const effectiveCorrect = outcome.correct && !outcome.hintUsed;
  const shouldUpdateMastery =
    !step.isRetry && !state.scoredItemIds.includes(step.item.id);

  if (!shouldUpdateMastery) {
    return {
      nextState: state,
      shouldUpdateMastery: false,
      effectiveCorrect,
      requeued: false,
    };
  }

  const scoredItemIds = [...state.scoredItemIds, step.item.id];
  const requeuedItemIds = [...state.requeuedItemIds];
  const queue = [...state.queue];
  const stats = { ...state.stats };
  let requeued = false;

  if (outcome.hintUsed) {
    stats.hintsUsed += 1;
  }

  if (effectiveCorrect) {
    stats.correctFirstTry += 1;
  } else {
    stats.incorrectFirstTry += 1;
    if (!requeuedItemIds.includes(step.item.id)) {
      queue.push({
        exercise: step.exercise,
        item: step.item,
        isRetry: true,
      });
      requeuedItemIds.push(step.item.id);
      requeued = true;
    }
  }

  return {
    nextState: {
      ...state,
      queue,
      scoredItemIds,
      requeuedItemIds,
      stats,
    },
    shouldUpdateMastery: true,
    effectiveCorrect,
    requeued,
  };
}

export function advanceSession(state: SessionState): SessionState {
  return {
    ...state,
    currentIndex: Math.min(state.currentIndex + 1, state.queue.length),
  };
}

export function isSessionComplete(state: SessionState): boolean {
  return state.currentIndex >= state.queue.length;
}
