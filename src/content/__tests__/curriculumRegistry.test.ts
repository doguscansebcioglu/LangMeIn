import { describe, expect, it } from 'vitest';
import { CEFR_LEVELS, LANGUAGES } from '../../domain/languages';
import {
  FALSE_FRIENDS_GUIDE_MD,
  PEDAGOGY_PLAYBOOK_MD,
  getCefrSpeechProfile,
  getCurriculumGuide,
  getLanguageCheatSheet,
  getLanguageCurriculumFocus,
  getPhoneticsGuide,
  getVerbsAndPatternsGuide,
} from '../curriculumRegistry';

describe('curriculumRegistry', () => {
  it('loads the pedagogy playbook, false friends guide, and 4 non-empty reference guides for every supported language', () => {
    expect(PEDAGOGY_PLAYBOOK_MD).toContain('Comprehensible Input');
    expect(PEDAGOGY_PLAYBOOK_MD).toContain('90–100 hours');
    expect(FALSE_FRIENDS_GUIDE_MD).toContain('False Friends');
    expect(FALSE_FRIENDS_GUIDE_MD).toContain('embarazada');

    for (const lang of LANGUAGES) {
      const sheet = getLanguageCheatSheet(lang.code);
      const guide = getCurriculumGuide(lang.code);
      const phonetics = getPhoneticsGuide(lang.code);
      const verbs = getVerbsAndPatternsGuide(lang.code);
      expect(sheet.length).toBeGreaterThan(500);
      expect(guide.length).toBeGreaterThan(500);
      expect(phonetics.length).toBeGreaterThan(400);
      expect(verbs.length).toBeGreaterThan(400);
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

  it('provides distinct CEFR speech calibration profiles and audio rates from A1 to C2', () => {
    const a1 = getCefrSpeechProfile('A1');
    const a2 = getCefrSpeechProfile('A2');
    const b2 = getCefrSpeechProfile('B2');
    const c1 = getCefrSpeechProfile('C1');

    expect(a1.defaultAudioRate).toBeLessThan(a2.defaultAudioRate);
    expect(a2.defaultAudioRate).toBeLessThan(b2.defaultAudioRate);
    expect(a1.nativeLanguageSharePct).toBeGreaterThan(a1.targetLanguageSharePct);
    expect(a1.nativeLanguageSharePct).toBeGreaterThan(a2.nativeLanguageSharePct);
    expect(b2.targetLanguageSharePct).toBeGreaterThan(a2.targetLanguageSharePct);
    expect(a1.sentenceLengthLimit).toContain('5-8 words');
    expect(a1.forbiddenForms.toLowerCase()).toContain('phrasal');
    expect(c1.pacingInstruction.toLowerCase()).toContain('native');
  });
});
