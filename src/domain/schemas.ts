import { z } from 'zod';
import type {
  ExercisePayload,
  ExerciseType,
  GeneratedExercise,
  GeneratedLesson,
} from './types';

const nonEmptyString = z.string().trim().min(1);

export const LanguageCodeSchema = z.enum([
  'en',
  'tr',
  'de',
  'es',
  'fr',
  'it',
  'ja',
]);

export const CefrLevelSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);

export const ExerciseTypeSchema = z.enum([
  'multiple_choice',
  'type_translation',
  'fill_blank',
  'listening',
]);

const EXPECTED_PLACEMENT_LEVELS = [
  'A1',
  'A1',
  'A2',
  'A2',
  'B1',
  'B1',
  'B2',
  'B2',
  'C1',
  'C1',
  'C2',
  'C2',
] as const;

export const PlacementQuestionSchema = z.object({
  level: CefrLevelSchema,
  prompt: nonEmptyString,
  options: z.tuple([
    nonEmptyString,
    nonEmptyString,
    nonEmptyString,
    nonEmptyString,
  ]),
  correctIndex: z.number().int().min(0).max(3),
  explanation: nonEmptyString,
});

export const PlacementTestSchema = z
  .object({
    questions: z.array(PlacementQuestionSchema).length(12),
  })
  .superRefine((data, ctx) => {
    data.questions.forEach((q, index) => {
      if (q.level !== EXPECTED_PLACEMENT_LEVELS[index]) {
        ctx.addIssue({
          code: 'custom',
          path: ['questions', index, 'level'],
          message: `Expected level ${EXPECTED_PLACEMENT_LEVELS[index]} at index ${index}`,
        });
      }
    });
  });

const WireExerciseFieldsSchema = z.object({
  type: ExerciseTypeSchema,
  prompt: z.string().optional().nullable(),
  options: z.array(z.string()).optional().nullable(),
  correctIndex: z.number().int().optional().nullable(),
  direction: z
    .enum(['native_to_target', 'target_to_native'])
    .optional()
    .nullable(),
  sentenceWithBlank: z.string().optional().nullable(),
  spokenText: z.string().optional().nullable(),
  fallbackPrompt: z.string().optional().nullable(),
  acceptedAnswers: z.array(z.string()).optional().nullable(),
  hint: nonEmptyString,
  explanation: nonEmptyString,
});

type WireExerciseFields = z.infer<typeof WireExerciseFieldsSchema>;

function cleanStringList(values: string[] | null | undefined): string[] {
  if (!values) return [];
  return values.map((v) => v.trim()).filter((v) => v.length > 0);
}

function validateWireExerciseFields(
  ex: WireExerciseFields,
  ctx: z.RefinementCtx,
  pathPrefix: Array<string | number>
): void {
  if (ex.type === 'multiple_choice') {
    if (!ex.prompt?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'prompt'],
        message: 'multiple_choice requires a non-empty prompt',
      });
    }
    const opts = cleanStringList(ex.options);
    if (opts.length !== 4) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'options'],
        message: 'multiple_choice requires 4 non-empty options',
      });
    }
    if (
      ex.correctIndex === null ||
      ex.correctIndex === undefined ||
      ex.correctIndex < 0 ||
      ex.correctIndex > 3
    ) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'correctIndex'],
        message: 'multiple_choice requires correctIndex between 0 and 3',
      });
    }
    return;
  }

  const accepted = cleanStringList(ex.acceptedAnswers);
  if (accepted.length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: [...pathPrefix, 'acceptedAnswers'],
      message: `${ex.type} requires at least one accepted answer`,
    });
  }

  if (ex.type === 'type_translation') {
    if (!ex.prompt?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'prompt'],
        message: 'type_translation requires a non-empty prompt',
      });
    }
    if (!ex.direction) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'direction'],
        message: 'type_translation requires direction',
      });
    }
  } else if (ex.type === 'fill_blank') {
    if (!ex.prompt?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'prompt'],
        message: 'fill_blank requires a non-empty prompt',
      });
    }
    if (!ex.sentenceWithBlank?.includes('___')) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'sentenceWithBlank'],
        message: 'fill_blank sentenceWithBlank must contain ___',
      });
    }
  } else if (ex.type === 'listening') {
    if (!ex.spokenText?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'spokenText'],
        message: 'listening requires spokenText',
      });
    }
    if (!ex.fallbackPrompt?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: [...pathPrefix, 'fallbackPrompt'],
        message: 'listening requires fallbackPrompt',
      });
    }
  }
}

function toExercisePayload(ex: WireExerciseFields): ExercisePayload {
  const hint = ex.hint.trim();
  const explanation = ex.explanation.trim();

  if (ex.type === 'multiple_choice') {
    const opts = cleanStringList(ex.options);
    return {
      type: 'multiple_choice',
      prompt: ex.prompt!.trim(),
      options: [opts[0], opts[1], opts[2], opts[3]],
      correctIndex: ex.correctIndex!,
      hint,
      explanation,
    };
  }

  const acceptedAnswers = cleanStringList(ex.acceptedAnswers);

  if (ex.type === 'type_translation') {
    return {
      type: 'type_translation',
      prompt: ex.prompt!.trim(),
      direction: ex.direction!,
      acceptedAnswers,
      hint,
      explanation,
    };
  }

  if (ex.type === 'fill_blank') {
    return {
      type: 'fill_blank',
      prompt: ex.prompt!.trim(),
      sentenceWithBlank: ex.sentenceWithBlank!.trim(),
      acceptedAnswers,
      hint,
      explanation,
    };
  }

  return {
    type: 'listening',
    spokenText: ex.spokenText!.trim(),
    fallbackPrompt: ex.fallbackPrompt!.trim(),
    acceptedAnswers,
    hint,
    explanation,
  };
}

const WireLessonExerciseSchema = WireExerciseFieldsSchema.extend({
  itemIndex: z.number().int().min(0).max(7),
});

const WireVocabItemSchema = z.object({
  term: nonEmptyString,
  translation: nonEmptyString,
  romanization: z.string().optional().nullable(),
  example: nonEmptyString,
});

const DialogueLineWireSchema = z.object({
  speaker: nonEmptyString,
  text: nonEmptyString,
  translation: nonEmptyString,
  romanization: z.string().optional().nullable(),
});

const LessonDialogueWireSchema = z.object({
  title: nonEmptyString,
  setting: nonEmptyString,
  lines: z.array(DialogueLineWireSchema).min(3).max(8),
});

const LessonPatternWireSchema = z.object({
  title: nonEmptyString,
  explanation: nonEmptyString,
  example: nonEmptyString,
});

const LessonTeachingNotesWireSchema = z.object({
  overview: nonEmptyString,
  patterns: z.array(LessonPatternWireSchema).min(1).max(5),
  culturalTip: nonEmptyString,
});

const LessonRoleplayPromptWireSchema = z.object({
  scenario: nonEmptyString,
  teacherRole: nonEmptyString,
  learnerGoal: nonEmptyString,
});

export const GeneratedLessonWireSchema = z
  .object({
    dialogue: LessonDialogueWireSchema,
    teachingNotes: LessonTeachingNotesWireSchema,
    roleplayPrompt: LessonRoleplayPromptWireSchema,
    items: z.array(WireVocabItemSchema).length(8),
    exercises: z.array(WireLessonExerciseSchema).length(10),
  })
  .superRefine((data, ctx) => {
    const coveredItems = new Set<number>();
    const coveredTypes = new Set<ExerciseType>();

    data.exercises.forEach((ex, index) => {
      validateWireExerciseFields(ex, ctx, ['exercises', index]);
      coveredItems.add(ex.itemIndex);
      coveredTypes.add(ex.type);
    });

    for (let i = 0; i < 8; i += 1) {
      if (!coveredItems.has(i)) {
        ctx.addIssue({
          code: 'custom',
          path: ['exercises'],
          message: `Item index ${i} is not covered by any exercise`,
        });
      }
    }

    const requiredTypes: ExerciseType[] = [
      'multiple_choice',
      'type_translation',
      'fill_blank',
      'listening',
    ];
    for (const type of requiredTypes) {
      if (!coveredTypes.has(type)) {
        ctx.addIssue({
          code: 'custom',
          path: ['exercises'],
          message: `Exercise type ${type} must appear at least once`,
        });
      }
    }
  })
  .transform(
    (data): GeneratedLesson => ({
      dialogue: {
        title: data.dialogue.title.trim(),
        setting: data.dialogue.setting.trim(),
        lines: data.dialogue.lines.map((line) => ({
          speaker: line.speaker.trim(),
          text: line.text.trim(),
          translation: line.translation.trim(),
          ...(line.romanization?.trim()
            ? { romanization: line.romanization.trim() }
            : {}),
        })),
      },
      teachingNotes: {
        overview: data.teachingNotes.overview.trim(),
        patterns: data.teachingNotes.patterns.map((p) => ({
          title: p.title.trim(),
          explanation: p.explanation.trim(),
          example: p.example.trim(),
        })),
        culturalTip: data.teachingNotes.culturalTip.trim(),
      },
      roleplayPrompt: {
        scenario: data.roleplayPrompt.scenario.trim(),
        teacherRole: data.roleplayPrompt.teacherRole.trim(),
        learnerGoal: data.roleplayPrompt.learnerGoal.trim(),
      },
      items: data.items.map((item) => ({
        term: item.term.trim(),
        translation: item.translation.trim(),
        ...(item.romanization?.trim()
          ? { romanization: item.romanization.trim() }
          : {}),
        example: item.example.trim(),
      })),
      exercises: data.exercises.map(
        (ex): GeneratedExercise => ({
          itemIndex: ex.itemIndex,
          type: ex.type,
          payload: toExercisePayload(ex),
        })
      ),
    })
  );

export function createReviewBatchWireSchema(
  expectedItemIds: readonly string[]
) {
  const expectedSet = new Set(expectedItemIds);
  const WireReviewExerciseSchema = WireExerciseFieldsSchema.extend({
    itemId: nonEmptyString,
  });

  return z
    .object({
      exercises: z.array(WireReviewExerciseSchema),
    })
    .superRefine((data, ctx) => {
      const seen = new Set<string>();
      data.exercises.forEach((ex, index) => {
        validateWireExerciseFields(ex, ctx, ['exercises', index]);
        if (!expectedSet.has(ex.itemId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['exercises', index, 'itemId'],
            message: `Unexpected itemId: ${ex.itemId}`,
          });
        }
        if (seen.has(ex.itemId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['exercises', index, 'itemId'],
            message: `Duplicate itemId: ${ex.itemId}`,
          });
        }
        seen.add(ex.itemId);
      });

      for (const expectedId of expectedItemIds) {
        if (!seen.has(expectedId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['exercises'],
            message: `Missing exercise for itemId: ${expectedId}`,
          });
        }
      }
    })
    .transform((data) =>
      data.exercises.map((ex) => ({
        itemId: ex.itemId,
        type: ex.type,
        payload: toExercisePayload(ex),
      }))
    );
}

const StoredExercisePayloadSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('multiple_choice'),
    prompt: nonEmptyString,
    options: z.tuple([
      nonEmptyString,
      nonEmptyString,
      nonEmptyString,
      nonEmptyString,
    ]),
    correctIndex: z.number().int().min(0).max(3),
    hint: nonEmptyString,
    explanation: nonEmptyString,
  }),
  z.object({
    type: z.literal('type_translation'),
    prompt: nonEmptyString,
    direction: z.enum(['native_to_target', 'target_to_native']),
    acceptedAnswers: z.array(nonEmptyString).min(1),
    hint: nonEmptyString,
    explanation: nonEmptyString,
  }),
  z.object({
    type: z.literal('fill_blank'),
    prompt: nonEmptyString,
    sentenceWithBlank: nonEmptyString,
    acceptedAnswers: z.array(nonEmptyString).min(1),
    hint: nonEmptyString,
    explanation: nonEmptyString,
  }),
  z.object({
    type: z.literal('listening'),
    spokenText: nonEmptyString,
    fallbackPrompt: nonEmptyString,
    acceptedAnswers: z.array(nonEmptyString).min(1),
    hint: nonEmptyString,
    explanation: nonEmptyString,
  }),
]);

export const ProfileBackupSchema = z
  .object({
    formatVersion: z.literal(1),
    exportedAt: z.number(),
    profile: z
      .object({
        id: nonEmptyString,
        name: nonEmptyString,
        nativeLanguage: LanguageCodeSchema,
        createdAt: z.number(),
      })
      .strict(),
    courses: z.array(
      z.object({
        id: nonEmptyString,
        profileId: nonEmptyString,
        targetLanguage: LanguageCodeSchema,
        level: CefrLevelSchema,
        placementDone: z.boolean(),
        createdAt: z.number(),
      })
    ),
    lessons: z.array(
      z.object({
        id: nonEmptyString,
        courseId: nonEmptyString,
        topic: nonEmptyString,
        level: CefrLevelSchema,
        status: z.enum(['in_progress', 'completed']),
        stage: z
          .enum(['immerse', 'explain', 'practice', 'speak', 'completed'])
          .optional(),
        dialogue: z
          .object({
            title: nonEmptyString,
            setting: nonEmptyString,
            lines: z.array(
              z.object({
                speaker: nonEmptyString,
                text: nonEmptyString,
                translation: nonEmptyString,
                romanization: z.string().optional(),
              })
            ),
          })
          .optional(),
        teachingNotes: z
          .object({
            overview: nonEmptyString,
            patterns: z.array(
              z.object({
                title: nonEmptyString,
                explanation: nonEmptyString,
                example: nonEmptyString,
              })
            ),
            culturalTip: nonEmptyString,
          })
          .optional(),
        roleplayPrompt: z
          .object({
            scenario: nonEmptyString,
            teacherRole: nonEmptyString,
            learnerGoal: nonEmptyString,
          })
          .optional(),
        createdAt: z.number(),
      })
    ),
    items: z.array(
      z.object({
        id: nonEmptyString,
        courseId: nonEmptyString,
        lessonId: nonEmptyString,
        term: nonEmptyString,
        translation: nonEmptyString,
        romanization: z.string().optional(),
        example: nonEmptyString,
        mastery: z.number().int().min(0).max(5),
        dueAt: z.number().nullable(),
        lastExerciseType: ExerciseTypeSchema.optional(),
      })
    ),
    exercises: z.array(
      z.object({
        id: nonEmptyString,
        lessonId: nonEmptyString.nullable(),
        itemId: nonEmptyString,
        type: ExerciseTypeSchema,
        payload: StoredExercisePayloadSchema,
        orderIndex: z.number().int().optional(),
        createdAt: z.number(),
      })
    ),
    attempts: z.array(
      z.object({
        id: nonEmptyString,
        exerciseId: nonEmptyString,
        itemId: nonEmptyString,
        correct: z.boolean(),
        hintUsed: z.boolean().optional(),
        answeredAt: z.number(),
      })
    ),
    grammarProgress: z
      .array(
        z.object({
          id: nonEmptyString,
          courseId: nonEmptyString,
          unitId: nonEmptyString,
          level: CefrLevelSchema,
          status: z.enum(['not_started', 'in_progress', 'mastered', 'deferred']),
          reason: z.string().optional(),
          updatedAt: z.number(),
        })
      )
      .optional(),
    teacherNotes: z
      .array(
        z.object({
          id: nonEmptyString,
          courseId: nonEmptyString,
          category: z.enum(['mistake', 'strength', 'preference', 'session_summary']),
          content: nonEmptyString,
          unitId: z.string().optional(),
          resolved: z.boolean().optional(),
          createdAt: z.number(),
        })
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    const courseIds = new Set(data.courses.map((c) => c.id));
    const lessonIds = new Set(data.lessons.map((l) => l.id));
    const itemIds = new Set(data.items.map((i) => i.id));
    const exerciseIds = new Set(data.exercises.map((e) => e.id));

    data.courses.forEach((course, idx) => {
      if (course.profileId !== data.profile.id) {
        ctx.addIssue({
          code: 'custom',
          path: ['courses', idx, 'profileId'],
          message: 'Course profileId does not match backup profile.id',
        });
      }
    });

    data.lessons.forEach((lesson, idx) => {
      if (!courseIds.has(lesson.courseId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lessons', idx, 'courseId'],
          message: 'Lesson references unknown courseId',
        });
      }
    });

    data.items.forEach((item, idx) => {
      if (!courseIds.has(item.courseId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', idx, 'courseId'],
          message: 'Item references unknown courseId',
        });
      }
      if (!lessonIds.has(item.lessonId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', idx, 'lessonId'],
          message: 'Item references unknown lessonId',
        });
      }
    });

    data.exercises.forEach((exercise, idx) => {
      if (!itemIds.has(exercise.itemId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['exercises', idx, 'itemId'],
          message: 'Exercise references unknown itemId',
        });
      }
      if (exercise.lessonId !== null && !lessonIds.has(exercise.lessonId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['exercises', idx, 'lessonId'],
          message: 'Exercise references unknown lessonId',
        });
      }
    });

    data.attempts.forEach((attempt, idx) => {
      if (!exerciseIds.has(attempt.exerciseId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['attempts', idx, 'exerciseId'],
          message: 'Attempt references unknown exerciseId',
        });
      }
      if (!itemIds.has(attempt.itemId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['attempts', idx, 'itemId'],
          message: 'Attempt references unknown itemId',
        });
      }
    });
  });

export type ProfileBackup = z.infer<typeof ProfileBackupSchema>;

export const PLACEMENT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      description: 'Exactly 12 questions, 2 per CEFR level from A1 to C2.',
      items: {
        type: 'object',
        properties: {
          level: {
            type: 'string',
            enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
          },
          prompt: { type: 'string' },
          options: {
            type: 'array',
            items: { type: 'string' },
          },
          correctIndex: { type: 'integer' },
          explanation: { type: 'string' },
        },
        required: ['level', 'prompt', 'options', 'correctIndex', 'explanation'],
      },
    },
  },
  required: ['questions'],
};

const WIRE_EXERCISE_PROPERTIES = {
  type: {
    type: 'string',
    enum: ['multiple_choice', 'type_translation', 'fill_blank', 'listening'],
  },
  prompt: { type: 'string' },
  options: { type: 'array', items: { type: 'string' } },
  correctIndex: { type: 'integer' },
  direction: {
    type: 'string',
    enum: ['native_to_target', 'target_to_native'],
  },
  sentenceWithBlank: { type: 'string' },
  spokenText: { type: 'string' },
  fallbackPrompt: { type: 'string' },
  acceptedAnswers: { type: 'array', items: { type: 'string' } },
  hint: { type: 'string' },
  explanation: { type: 'string' },
};

export const LESSON_JSON_SCHEMA = {
  type: 'object',
  properties: {
    dialogue: {
      type: 'object',
      description: '4 to 6 line natural mini-dialogue introducing the 8 target items in context.',
      properties: {
        title: { type: 'string' },
        setting: { type: 'string' },
        lines: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              speaker: { type: 'string' },
              text: { type: 'string' },
              translation: { type: 'string' },
              romanization: { type: 'string' },
            },
            required: ['speaker', 'text', 'translation'],
          },
        },
      },
      required: ['title', 'setting', 'lines'],
    },
    teachingNotes: {
      type: 'object',
      description: 'Teacher explanations, grammar patterns, and cultural tip written in nativeLanguage.',
      properties: {
        overview: { type: 'string' },
        patterns: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              explanation: { type: 'string' },
              example: { type: 'string' },
            },
            required: ['title', 'explanation', 'example'],
          },
        },
        culturalTip: { type: 'string' },
      },
      required: ['overview', 'patterns', 'culturalTip'],
    },
    roleplayPrompt: {
      type: 'object',
      description: 'Live AI Teacher roleplay scenario grounded in the lesson.',
      properties: {
        scenario: { type: 'string' },
        teacherRole: { type: 'string' },
        learnerGoal: { type: 'string' },
      },
      required: ['scenario', 'teacherRole', 'learnerGoal'],
    },
    items: {
      type: 'array',
      description: 'Exactly 8 vocabulary items.',
      items: {
        type: 'object',
        properties: {
          term: { type: 'string' },
          translation: { type: 'string' },
          romanization: { type: 'string' },
          example: { type: 'string' },
        },
        required: ['term', 'translation', 'example'],
      },
    },
    exercises: {
      type: 'array',
      description:
        'Exactly 10 exercises covering every itemIndex 0..7 and all 4 exercise types.',
      items: {
        type: 'object',
        properties: {
          itemIndex: { type: 'integer' },
          ...WIRE_EXERCISE_PROPERTIES,
        },
        required: ['itemIndex', 'type', 'hint', 'explanation'],
      },
    },
  },
  required: [
    'dialogue',
    'teachingNotes',
    'roleplayPrompt',
    'items',
    'exercises',
  ],
};

export const REVIEW_BATCH_JSON_SCHEMA = {
  type: 'object',
  properties: {
    exercises: {
      type: 'array',
      description: 'One fresh exercise per requested itemId.',
      items: {
        type: 'object',
        properties: {
          itemId: { type: 'string' },
          ...WIRE_EXERCISE_PROPERTIES,
        },
        required: ['itemId', 'type', 'hint', 'explanation'],
      },
    },
  },
  required: ['exercises'],
};

export const TutorTurnResponseSchema = z.object({
  reply: nonEmptyString,
  whiteboardCard: z
    .object({
      title: nonEmptyString,
      explanation: nonEmptyString,
      correctExample: nonEmptyString,
      incorrectExample: z.string().optional(),
    })
    .optional(),
  saveVocab: z
    .object({
      term: nonEmptyString,
      translation: nonEmptyString,
      example: nonEmptyString,
    })
    .optional(),
  unitStatusUpdate: z
    .object({
      unitId: nonEmptyString,
      status: z.enum(['in_progress', 'mastered', 'deferred']),
      reason: z.string().optional(),
    })
    .optional(),
  teacherNote: z
    .object({
      category: z.enum(['mistake', 'strength', 'preference', 'session_summary']),
      note: nonEmptyString,
      unitId: z.string().optional(),
    })
    .optional(),
});

export type TutorTurnResponse = z.infer<typeof TutorTurnResponseSchema>;

export const TUTOR_TURN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description:
        'Concise 1-3 sentence teacher response calibrated to CEFR level, ending with a prompt or follow-up question.',
    },
    whiteboardCard: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        explanation: { type: 'string' },
        correctExample: { type: 'string' },
        incorrectExample: { type: 'string' },
      },
      required: ['title', 'explanation', 'correctExample'],
    },
    saveVocab: {
      type: 'object',
      properties: {
        term: { type: 'string' },
        translation: { type: 'string' },
        example: { type: 'string' },
      },
      required: ['term', 'translation', 'example'],
    },
    unitStatusUpdate: {
      type: 'object',
      properties: {
        unitId: { type: 'string' },
        status: { type: 'string', enum: ['in_progress', 'mastered', 'deferred'] },
        reason: { type: 'string' },
      },
      required: ['unitId', 'status'],
    },
    teacherNote: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['mistake', 'strength', 'preference', 'session_summary'],
        },
        note: { type: 'string' },
        unitId: { type: 'string' },
      },
      required: ['category', 'note'],
    },
  },
  required: ['reply'],
};
