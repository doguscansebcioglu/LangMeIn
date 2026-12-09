import { describe, expect, it } from 'vitest';
import {
  buildLessonPrompts,
  buildLiveTeacherSystemInstruction,
} from '../prompts';

describe('pedagogical prompts v2', () => {
  it('buildLessonPrompts teaches dialogue + contrastive patterns + chunking + roleplay in nativeLanguage', () => {
    const { systemInstruction, prompt } = buildLessonPrompts({
      nativeLanguage: 'tr',
      targetLanguage: 'de',
      level: 'A2',
      topic: 'Train travel',
    });

    expect(systemInstruction).toContain('Turkish');
    expect(systemInstruction).toContain('German');
    expect(prompt).toContain('dialogue');
    expect(prompt).toContain('teachingNotes');
    expect(prompt).toContain('roleplayPrompt');
    expect(prompt).toContain('Comprehensible Input');
    expect(prompt).toContain('culturalTip');
  });

  it('buildLiveTeacherSystemInstruction distinguishes Bilingual Coach vs Full Immersion', () => {
    const coach = buildLiveTeacherSystemInstruction({
      nativeLanguage: 'tr',
      targetLanguage: 'es',
      level: 'A2',
      mode: 'coach',
      topic: 'Ordering coffee',
      vocabTerms: ['un café', 'por favor'],
      roleplayPrompt: {
        scenario: 'Ordering at a Madrid cafe',
        teacherRole: 'Barista',
        learnerGoal: 'Order politely and pay',
      },
    });
    expect(coach).toContain('Spanish');
    expect(coach).toContain('Turkish');
    expect(coach).toContain('recast');
    expect(coach).toContain('un café');
    expect(coach).toContain('Barista');

    const immersion = buildLiveTeacherSystemInstruction({
      nativeLanguage: 'tr',
      targetLanguage: 'es',
      level: 'B1',
      mode: 'immersion',
      topic: 'Job interview',
    });
    expect(immersion).toContain('ONLY in Spanish');
    expect(immersion).toContain('Job interview');
  });
});
