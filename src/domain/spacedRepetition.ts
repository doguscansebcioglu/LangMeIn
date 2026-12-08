import type { Exercise, VocabItem } from './types';

export const MASTERY_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30] as const;

const DAY_MS = 86_400_000;

export function computeNextReview(
  currentMastery: number,
  effectiveCorrect: boolean,
  nowMs: number
): { mastery: number; dueAt: number } {
  const clamped = Math.max(0, Math.min(5, Math.trunc(currentMastery)));
  const mastery = effectiveCorrect
    ? Math.min(5, clamped + 1)
    : Math.max(0, clamped - 2);
  const days = MASTERY_INTERVAL_DAYS[mastery];

  return {
    mastery,
    dueAt: nowMs + days * DAY_MS,
  };
}

export function getDueItems(
  items: readonly VocabItem[],
  nowMs: number,
  limit = 20
): VocabItem[] {
  return items
    .filter((item) => item.dueAt !== null && item.dueAt <= nowMs)
    .sort((a, b) => {
      const diff = (a.dueAt as number) - (b.dueAt as number);
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    })
    .slice(0, limit);
}

export function pickExerciseForReview(
  item: VocabItem,
  itemExercises: readonly Exercise[]
): Exercise | null {
  if (itemExercises.length === 0) {
    return null;
  }

  const byNewest = (a: Exercise, b: Exercise) => b.createdAt - a.createdAt;
  const preferred = item.lastExerciseType
    ? itemExercises.filter((ex) => ex.type !== item.lastExerciseType)
    : [...itemExercises];

  if (preferred.length > 0) {
    return [...preferred].sort(byNewest)[0];
  }

  return [...itemExercises].sort(byNewest)[0];
}
