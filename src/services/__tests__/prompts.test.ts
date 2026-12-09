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

  it('grounds lesson and live teacher prompts in target language CEFR curriculum milestones and common traps', () => {
    const lesson = buildLessonPrompts({
      nativeLanguage: 'en',
      targetLanguage: 'de',
      level: 'A2',
      topic: 'Travel',
    });
    expect(lesson.prompt).toContain('Perfekt');
    expect(lesson.prompt).toContain('Dativ');

    const live = buildLiveTeacherSystemInstruction({
      nativeLanguage: 'en',
      targetLanguage: 'ja',
      level: 'A1',
      mode: 'coach',
      topic: 'Shopping',
    });
    expect(live).toContain('N5');
    expect(live).toContain('kirei');
  });

  it('builds adaptive curriculum Live Teacher prompt with mastery gate, strict correction, deferral, whiteboard, and notes', () => {
    const prompt = buildLiveTeacherSystemInstruction({
      nativeLanguage: 'tr',
      targetLanguage: 'de',
      level: 'A2',
      mode: 'coach',
      activeGrammarUnit: {
        id: 'de-a2-dativ-case',
        language: 'de',
        level: 'A2',
        order: 2,
        title: 'Dativ Case & Core Dativ Prepositions',
        summary: 'Use indirect objects cleanly.',
        keyRule: 'dem (m/n), der (f), den + -n (pl).',
        commonTrap: 'Using Ich bin kalt instead of Mir ist kalt.',
      },
      deferredUnits: [
        {
          unitId: 'de-a2-perfekt-haben-sein',
          title: 'Perfekt (haben vs sein)',
          reason: 'Confused gehen auxiliary',
        },
      ],
      teacherNotes: [
        {
          id: 'n1',
          courseId: 'c1',
          category: 'mistake',
          content: 'Forgets verb at end with weil.',
          resolved: false,
          createdAt: 1000,
        },
      ],
    });

    expect(prompt).toContain('de-a2-dativ-case');
    expect(prompt).toContain('Dativ Case');
    expect(prompt).toContain('2-3 accurate');
    expect(prompt).toContain('deferred');
    expect(prompt).toContain('Forgets verb at end with weil');
    expect(prompt).toContain('Perfekt (haben vs sein)');
    expect(prompt).toContain('show_whiteboard_card');
  });

  it('calibrates spoken sentence length, pacing, banned forms, and dynamic step-up/down by CEFR level', () => {
    const a1En = buildLiveTeacherSystemInstruction({
      nativeLanguage: 'tr',
      targetLanguage: 'en',
      level: 'A1',
      mode: 'coach',
    });
    expect(a1En).toContain('5-8 words');
    expect(a1En.toLowerCase()).toContain('phrasal');
    expect(a1En.toLowerCase()).toContain('0.8x');
    expect(a1En.toLowerCase()).toContain('simplify');

    const c1En = buildLiveTeacherSystemInstruction({
      nativeLanguage: 'tr',
      targetLanguage: 'en',
      level: 'C1',
      mode: 'immersion',
    });
    expect(c1En.toLowerCase()).toContain('native');
    expect(c1En).not.toContain('5-8 words');
  });

  it('anchors A1/A2 Bilingual Coach predominantly in nativeLanguage and gradually shifts toward targetLanguage at higher levels', () => {
    const a1Es = buildLiveTeacherSystemInstruction({
      nativeLanguage: 'tr',
      targetLanguage: 'es',
      level: 'A1',
      mode: 'coach',
    });
    expect(a1Es).toContain('75% Turkish');
    expect(a1Es).toContain('25% Spanish');
    expect(a1Es).toContain('Do NOT speak mostly in Spanish');
    expect(a1Es).toContain('Start speaking in Turkish first');

    const b2Es = buildLiveTeacherSystemInstruction({
      nativeLanguage: 'tr',
      targetLanguage: 'es',
      level: 'B2',
      mode: 'coach',
    });
    expect(b2Es).toContain('90% Spanish');
    expect(b2Es).not.toContain('Do NOT speak mostly in Spanish');
  });
});
