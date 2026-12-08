import { CEFR_LEVELS } from './languages';
import type { CefrLevel } from './types';

export function scorePlacementTest(
  answers: ReadonlyArray<{ level: CefrLevel; correct: boolean }>
): CefrLevel {
  const correctByLevel = new Map<CefrLevel, number>();
  for (const level of CEFR_LEVELS) {
    correctByLevel.set(level, 0);
  }

  for (const answer of answers) {
    if (answer.correct) {
      correctByLevel.set(
        answer.level,
        (correctByLevel.get(answer.level) ?? 0) + 1
      );
    }
  }

  let highestPassed: CefrLevel = 'A1';
  for (const level of CEFR_LEVELS) {
    const count = correctByLevel.get(level) ?? 0;
    if (count >= 1) {
      highestPassed = level;
    } else {
      break;
    }
  }

  return highestPassed;
}
