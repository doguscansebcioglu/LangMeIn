import { describe, expect, it } from 'vitest';
import { scorePlacementTest } from '../placement';

describe('scorePlacementTest', () => {
  it('returns A1 when A1 has 0 of 2 correct', () => {
    expect(
      scorePlacementTest([
        { level: 'A1', correct: false },
        { level: 'A1', correct: false },
        { level: 'A2', correct: true },
        { level: 'A2', correct: true },
      ])
    ).toBe('A1');
  });

  it('returns A1 when A1 has 1 of 2 correct and A2 has 0 of 2', () => {
    expect(
      scorePlacementTest([
        { level: 'A1', correct: true },
        { level: 'A1', correct: false },
        { level: 'A2', correct: false },
        { level: 'A2', correct: false },
      ])
    ).toBe('A1');
  });

  it('stops at the first level with 0 of 2 correct even if later levels have correct answers', () => {
    expect(
      scorePlacementTest([
        { level: 'A1', correct: true },
        { level: 'A1', correct: false },
        { level: 'A2', correct: true },
        { level: 'A2', correct: true },
        { level: 'B1', correct: false },
        { level: 'B1', correct: false },
        { level: 'B2', correct: true },
        { level: 'B2', correct: true },
        { level: 'C1', correct: false },
        { level: 'C1', correct: false },
        { level: 'C2', correct: false },
        { level: 'C2', correct: false },
      ])
    ).toBe('A2');
  });

  it('returns C2 when every level has at least 1 of 2 correct', () => {
    expect(
      scorePlacementTest([
        { level: 'A1', correct: true },
        { level: 'A1', correct: false },
        { level: 'A2', correct: false },
        { level: 'A2', correct: true },
        { level: 'B1', correct: true },
        { level: 'B1', correct: false },
        { level: 'B2', correct: true },
        { level: 'B2', correct: false },
        { level: 'C1', correct: false },
        { level: 'C1', correct: true },
        { level: 'C2', correct: true },
        { level: 'C2', correct: false },
      ])
    ).toBe('C2');
  });
});
