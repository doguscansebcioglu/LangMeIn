import { describe, expect, it } from 'vitest';
import { CEFR_LEVELS, LANGUAGES } from '../../domain/languages';
import {
  PEDAGOGY_PLAYBOOK_MD,
  getCurriculumGuide,
  getLanguageCheatSheet,
  getLanguageCurriculumFocus,
} from '../curriculumRegistry';

describe('curriculumRegistry', () => {
  it('loads the pedagogy playbook and a non-empty cheat sheet + curriculum guide for every supported language', () => {
    expect(PEDAGOGY_PLAYBOOK_MD).toContain('Comprehensible Input');
    expect(PEDAGOGY_PLAYBOOK_MD).toContain('90–100 hours');

    for (const lang of LANGUAGES) {
      const sheet = getLanguageCheatSheet(lang.code);
      const guide = getCurriculumGuide(lang.code);
      expect(sheet.length).toBeGreaterThan(500);
      expect(guide.length).toBeGreaterThan(500);
    }
  });

  it('returns targeted CEFR grammar & trap focus strings for every language and level', () => {
    for (const lang of LANGUAGES) {
      for (const level of CEFR_LEVELS) {
        const focus = getLanguageCurriculumFocus(lang.code, level);
        expect(focus.grammarMilestones.length).toBeGreaterThan(10);
        expect(focus.commonTraps.length).toBeGreaterThan(10);
      }
    }

    const deA2 = getLanguageCurriculumFocus('de', 'A2');
    expect(deA2.grammarMilestones).toContain('Perfekt');
    expect(deA2.commonTraps).toContain('Dativ');

    const jaA1 = getLanguageCurriculumFocus('ja', 'A1');
    expect(jaA1.grammarMilestones).toContain('N5');
  });
});
