import { describe, expect, it } from 'vitest';
import {
  GeneratedLessonWireSchema,
  PlacementTestSchema,
  ProfileBackupSchema,
  createReviewBatchWireSchema,
} from '../schemas';
import type { CefrLevel } from '../types';

function makeValidLessonWire() {
  const items = Array.from({ length: 8 }, (_, i) => ({
    term: `term-${i}`,
    translation: `translation-${i}`,
    romanization: `roma-${i}`,
    example: `Example sentence for term-${i}.`,
  }));

  const types = [
    'multiple_choice',
    'type_translation',
    'fill_blank',
    'listening',
    'multiple_choice',
    'type_translation',
    'fill_blank',
    'listening',
    'multiple_choice',
    'type_translation',
  ] as const;

  const exercises = types.map((type, idx) => {
    const itemIndex = idx < 8 ? idx : idx - 8;
    if (type === 'multiple_choice') {
      return {
        itemIndex,
        type,
        prompt: `Pick ${itemIndex}`,
        options: ['a', 'b', 'c', 'd'],
        correctIndex: 0,
        hint: 'Look closely',
        explanation: 'Explanation here.',
      };
    }
    if (type === 'type_translation') {
      return {
        itemIndex,
        type,
        prompt: `Translate ${itemIndex}`,
        direction: 'native_to_target',
        acceptedAnswers: [`term-${itemIndex}`],
        hint: 'Starts with t',
        explanation: 'Explanation here.',
      };
    }
    if (type === 'fill_blank') {
      return {
        itemIndex,
        type,
        prompt: `Fill blank ${itemIndex}`,
        sentenceWithBlank: `This is ___ example.`,
        acceptedAnswers: [`term-${itemIndex}`],
        hint: 'Context clue',
        explanation: 'Explanation here.',
      };
    }
    return {
      itemIndex,
      type: 'listening',
      prompt: `Listen ${itemIndex}`,
      spokenText: `term-${itemIndex}`,
      fallbackPrompt: `Translate listening ${itemIndex}`,
      acceptedAnswers: [`term-${itemIndex}`],
      hint: 'Listen again',
      explanation: 'Explanation here.',
    };
  });

  return {
    dialogue: {
      title: 'Coffee Chat',
      setting: 'At a neighborhood cafe',
      lines: [
        {
          speaker: 'Tutor',
          text: 'Line 1 with term-0',
          translation: 'Trans 1',
          romanization: 'Roma 1',
        },
        { speaker: 'Alex', text: 'Line 2 with term-1', translation: 'Trans 2' },
        { speaker: 'Tutor', text: 'Line 3 with term-2', translation: 'Trans 3' },
        { speaker: 'Alex', text: 'Line 4 with term-3', translation: 'Trans 4' },
      ],
    },
    teachingNotes: {
      overview: 'Here is how speakers greet politely.',
      patterns: [
        {
          title: 'Polite requests',
          explanation: 'Use soft openers.',
          example: 'Example sentence.',
        },
      ],
      culturalTip: 'Always greet before ordering.',
    },
    roleplayPrompt: {
      scenario: 'Ordering coffee',
      teacherRole: 'Friendly barista',
      learnerGoal: 'Order a drink politely',
    },
    items,
    exercises,
  };
}

describe('PlacementTestSchema', () => {
  const levels: CefrLevel[] = [
    'A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2', 'C1', 'C1', 'C2', 'C2',
  ];

  it('accepts 12 ordered questions from A1 to C2', () => {
    const data = {
      questions: levels.map((level, i) => ({
        level,
        prompt: `Question ${i}`,
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 1,
        explanation: 'Because B is right.',
      })),
    };
    const parsed = PlacementTestSchema.safeParse(data);
    expect(parsed.success).toBe(true);
  });

  it('rejects out-of-order CEFR levels or wrong question count', () => {
    const badLevels = [...levels];
    badLevels[0] = 'C1';
    const parsed = PlacementTestSchema.safeParse({
      questions: badLevels.map((level, i) => ({
        level,
        prompt: `Q${i}`,
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 0,
        explanation: 'Exp',
      })),
    });
    expect(parsed.success).toBe(false);
  });
});

describe('GeneratedLessonWireSchema', () => {
  it('accepts a valid 8-item, 10-exercise lesson covering all items and all 4 exercise types', () => {
    const raw = makeValidLessonWire();
    const parsed = GeneratedLessonWireSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.items).toHaveLength(8);
      expect(parsed.data.exercises).toHaveLength(10);
      expect(parsed.data.exercises[0].payload.type).toBe('multiple_choice');
    }
  });

  it('rejects a lesson that leaves out item 7', () => {
    const raw = makeValidLessonWire();
    raw.exercises[7] = {
      ...raw.exercises[7],
      itemIndex: 0,
    };
    const parsed = GeneratedLessonWireSchema.safeParse(raw);
    expect(parsed.success).toBe(false);
  });

  it('rejects a lesson missing one of the 4 exercise types', () => {
    const raw = makeValidLessonWire();
    // Replace all listening exercises with type_translation
    raw.exercises = raw.exercises.map((ex) =>
      ex.type === 'listening'
        ? {
            itemIndex: ex.itemIndex,
            type: 'type_translation',
            prompt: 'Translate it',
            direction: 'native_to_target',
            acceptedAnswers: ['term'],
            hint: 'Hint',
            explanation: 'Exp',
          }
        : ex
    );
    const parsed = GeneratedLessonWireSchema.safeParse(raw);
    expect(parsed.success).toBe(false);
  });

  it('rejects fill_blank without ___ placeholder', () => {
    const raw = makeValidLessonWire();
    const fillIdx = raw.exercises.findIndex((e) => e.type === 'fill_blank');
    const exercises = raw.exercises as Array<Record<string, unknown>>;
    exercises[fillIdx] = {
      ...exercises[fillIdx],
      sentenceWithBlank: 'No blank marker here.',
    };
    const parsed = GeneratedLessonWireSchema.safeParse(raw);
    expect(parsed.success).toBe(false);
  });

  it('rejects lesson missing v2 dialogue, teachingNotes, or roleplayPrompt', () => {
    const raw = makeValidLessonWire();
    const { dialogue: _omitted, ...withoutDialogue } = raw;
    expect(GeneratedLessonWireSchema.safeParse(withoutDialogue).success).toBe(
      false
    );

    const tooFewLines = {
      ...raw,
      dialogue: {
        ...raw.dialogue,
        lines: raw.dialogue.lines.slice(0, 2),
      },
    };
    expect(GeneratedLessonWireSchema.safeParse(tooFewLines).success).toBe(false);
  });
});

describe('createReviewBatchWireSchema', () => {
  it('validates 1-to-1 item coverage for batched review generation', () => {
    const schema = createReviewBatchWireSchema(['item-a', 'item-b']);
    const valid = schema.safeParse({
      exercises: [
        {
          itemId: 'item-a',
          type: 'type_translation',
          prompt: 'Translate A',
          direction: 'native_to_target',
          acceptedAnswers: ['alpha'],
          hint: 'Starts with a',
          explanation: 'Means alpha.',
        },
        {
          itemId: 'item-b',
          type: 'multiple_choice',
          prompt: 'Pick B',
          options: ['beta', 'one', 'two', 'three'],
          correctIndex: 0,
          hint: 'B',
          explanation: 'Means beta.',
        },
      ],
    });
    expect(valid.success).toBe(true);

    const missing = schema.safeParse({
      exercises: [
        {
          itemId: 'item-a',
          type: 'type_translation',
          prompt: 'Translate A',
          direction: 'native_to_target',
          acceptedAnswers: ['alpha'],
          hint: 'Hint',
          explanation: 'Exp',
        },
      ],
    });
    expect(missing.success).toBe(false);
  });
});

describe('ProfileBackupSchema', () => {
  it('validates formatVersion 1 backup and rejects backups containing apiKey or broken references', () => {
    const validBackup = {
      formatVersion: 1,
      exportedAt: 1700000000000,
      profile: {
        id: 'p1',
        name: 'Alex',
        nativeLanguage: 'en',
        createdAt: 1000,
      },
      courses: [
        {
          id: 'c1',
          profileId: 'p1',
          targetLanguage: 'ja',
          level: 'A1',
          placementDone: true,
          createdAt: 1001,
        },
      ],
      lessons: [
        {
          id: 'l1',
          courseId: 'c1',
          topic: 'Greetings',
          level: 'A1',
          status: 'completed',
          createdAt: 1002,
        },
      ],
      items: [
        {
          id: 'i1',
          courseId: 'c1',
          lessonId: 'l1',
          term: 'こんにちは',
          translation: 'hello',
          romanization: 'konnichiwa',
          example: 'こんにちは！',
          mastery: 1,
          dueAt: 2000,
        },
      ],
      exercises: [
        {
          id: 'e1',
          lessonId: 'l1',
          itemId: 'i1',
          type: 'multiple_choice',
          payload: {
            type: 'multiple_choice',
            prompt: 'Hello?',
            options: ['こんにちは', 'さようなら', 'ありがとう', 'はい'],
            correctIndex: 0,
            hint: 'Daytime greeting',
            explanation: 'Konnichiwa means hello.',
          },
          orderIndex: 0,
          createdAt: 1003,
        },
      ],
      attempts: [
        {
          id: 'a1',
          exerciseId: 'e1',
          itemId: 'i1',
          correct: true,
          hintUsed: false,
          answeredAt: 1004,
        },
      ],
    };

    expect(ProfileBackupSchema.safeParse(validBackup).success).toBe(true);

    const withApiKey = {
      ...validBackup,
      profile: { ...validBackup.profile, apiKey: 'secret' },
    };
    expect(ProfileBackupSchema.safeParse(withApiKey).success).toBe(false);

    const brokenRef = {
      ...validBackup,
      items: [{ ...validBackup.items[0], lessonId: 'missing-lesson' }],
    };
    expect(ProfileBackupSchema.safeParse(brokenRef).success).toBe(false);

    const v2Backup = {
      ...validBackup,
      lessons: [
        {
          ...validBackup.lessons[0],
          stage: 'speak',
          dialogue: makeValidLessonWire().dialogue,
          teachingNotes: makeValidLessonWire().teachingNotes,
          roleplayPrompt: makeValidLessonWire().roleplayPrompt,
        },
      ],
    };
    expect(ProfileBackupSchema.safeParse(v2Backup).success).toBe(true);
  });
});
