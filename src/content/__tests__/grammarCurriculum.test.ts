import { describe, expect, it } from 'vitest';
import { CEFR_LEVELS, LANGUAGES } from '../../domain/languages';
import type { GrammarProgress } from '../../domain/types';
import {
  getGrammarUnitsForCourse,
  selectNextCurriculumUnit,
  summarizeLevelProgress,
} from '../grammarCurriculum';

describe('grammarCurriculum', () => {
  it('provides ordered CEFR A1-C2 grammar units for every supported language', () => {
    for (const lang of LANGUAGES) {
      for (const level of CEFR_LEVELS) {
        const units = getGrammarUnitsForCourse(lang.code, level);
        expect(units.length).toBeGreaterThanOrEqual(3);
        const orders = units.map((u) => u.order);
        expect(orders).toEqual([...orders].sort((a, b) => a - b));
      }
    }
  });

  it('prioritizes in_progress -> not_started -> deferred when selecting next unit without topic input', () => {
    const units = getGrammarUnitsForCourse('de', 'A2');
    expect(selectNextCurriculumUnit(units, [])?.id).toBe(units[0].id);

    const withDeferredAndActive: GrammarProgress[] = [
      {
        id: `c1:${units[0].id}`,
        courseId: 'c1',
        unitId: units[0].id,
        level: 'A2',
        status: 'deferred',
        reason: 'Needs fresh session',
        updatedAt: 1000,
      },
      {
        id: `c1:${units[1].id}`,
        courseId: 'c1',
        unitId: units[1].id,
        level: 'A2',
        status: 'in_progress',
        updatedAt: 2000,
      },
    ];
    expect(selectNextCurriculumUnit(units, withDeferredAndActive)?.id).toBe(
      units[1].id
    );

    const onlyDeferredLeft: GrammarProgress[] = units.map((u, idx) => ({
      id: `c1:${u.id}`,
      courseId: 'c1',
      unitId: u.id,
      level: 'A2',
      status: idx === 0 ? 'deferred' : 'mastered',
      updatedAt: 1000 + idx,
    }));
    expect(selectNextCurriculumUnit(units, onlyDeferredLeft)?.id).toBe(
      units[0].id
    );

    const summary = summarizeLevelProgress(units, onlyDeferredLeft);
    expect(summary.masteredCount).toBe(units.length - 1);
    expect(summary.deferredCount).toBe(1);
    expect(summary.totalCount).toBe(units.length);
  });
});
