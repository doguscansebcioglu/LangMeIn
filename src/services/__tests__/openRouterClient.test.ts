import { describe, expect, it, vi } from 'vitest';
import type { CefrLevel } from '../../domain/types';
import { createOpenRouterService } from '../openRouterClient';

function makeValidLessonJson() {
  const items = Array.from({ length: 8 }, (_, i) => ({
    term: `term-${i}`,
    translation: `trans-${i}`,
    example: `Example ${i}.`,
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
    return {
      itemIndex,
      type,
      prompt: `Prompt ${idx}`,
      options: ['a', 'b', 'c', 'd'],
      correctIndex: 0,
      direction: 'native_to_target',
      sentenceWithBlank: 'Use ___ here.',
      spokenText: `term-${itemIndex}`,
      fallbackPrompt: `Translate listening ${itemIndex}`,
      acceptedAnswers: [`term-${itemIndex}`],
      hint: 'Hint',
      explanation: 'Explanation',
    };
  });
  return JSON.stringify({
    dialogue: {
      title: 'Cafe Chat',
      setting: 'Cafe',
      lines: [
        { speaker: 'A', text: 'term-0', translation: 'trans-0' },
        { speaker: 'B', text: 'term-1', translation: 'trans-1' },
        { speaker: 'A', text: 'term-2', translation: 'trans-2' },
        { speaker: 'B', text: 'term-3', translation: 'trans-3' },
      ],
    },
    teachingNotes: {
      overview: 'Overview',
      patterns: [{ title: 'P1', explanation: 'Exp', example: 'Ex' }],
      culturalTip: 'Tip',
    },
    roleplayPrompt: {
      scenario: 'Ordering coffee',
      teacherRole: 'Barista',
      learnerGoal: 'Order drink',
    },
    items,
    exercises,
  });
}

function makePlacementJson() {
  const levels: CefrLevel[] = [
    'A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2', 'C1', 'C1', 'C2', 'C2',
  ];
  return JSON.stringify({
    questions: levels.map((level, i) => ({
      level,
      prompt: `Q${i}`,
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
      explanation: 'Exp',
    })),
  });
}

describe('createOpenRouterService', () => {
  it('validates API keys via GET /api/v1/key and maps 401/429 cleanly', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { label: 'my-key' } }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: 'Invalid credentials' } }),
          { status: 401 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: 'Rate limit exceeded' } }),
          { status: 429 }
        )
      );

    const service = createOpenRouterService(fetchMock as unknown as typeof fetch);

    const okRes = await service.validateApiKey('sk-or-v1-good');
    expect(okRes).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://openrouter.ai/api/v1/key',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer sk-or-v1-good',
        }),
      })
    );

    const authFail = await service.validateApiKey('sk-or-v1-bad');
    expect(authFail.ok).toBe(false);
    if (!authFail.ok) {
      expect(authFail.error.code).toBe('UNAUTHORIZED');
    }

    const rateFail = await service.validateApiKey('sk-or-v1-limit');
    expect(rateFail.ok).toBe(false);
    if (!rateFail.ok) {
      expect(rateFail.error.code).toBe('RATE_LIMITED');
    }
  });

  it('times out cleanly instead of hanging during validateApiKey', async () => {
    const stalledFetch = vi.fn(() => new Promise<Response>(() => {}));
    const service = createOpenRouterService(
      stalledFetch as unknown as typeof fetch,
      { validationTimeoutMs: 40 }
    );

    const res = await service.validateApiKey('sk-or-v1-slow');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('NETWORK');
      expect(res.error.userMessage).toMatch(/timed out/i);
    }
  });

  it('generates lessons with openrouter/auto by default, retries once on Zod mismatch, and sends attribution headers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ items: [], exercises: [] }) } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: `\`\`\`json\n${makeValidLessonJson()}\n\`\`\`` } }],
          }),
          { status: 200 }
        )
      );

    const service = createOpenRouterService(fetchMock as unknown as typeof fetch);

    const lesson = await service.generateLesson('sk-or-v1-test', {
      nativeLanguage: 'en',
      targetLanguage: 'es',
      level: 'A1',
      topic: 'Food',
    });

    expect(lesson.items).toHaveLength(8);
    expect(lesson.exercises).toHaveLength(10);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe('openrouter/auto');
    expect(body.response_format?.type).toBe('json_schema');
    expect((init?.headers as Record<string, string>)['X-Title']).toBe('LangMeIn');
  });

  it('falls back to prompt-only JSON when a model rejects response_format with 400', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { message: 'response_format json_schema is not supported by this model' },
          }),
          { status: 400 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: makeValidLessonJson() } }],
          }),
          { status: 200 }
        )
      );

    const service = createOpenRouterService(
      fetchMock as unknown as typeof fetch,
      { model: 'custom/free-model' }
    );

    const lesson = await service.generateLesson('sk-or-v1-test', {
      nativeLanguage: 'en',
      targetLanguage: 'de',
      level: 'A1',
      topic: 'Greetings',
    });

    expect(lesson.items).toHaveLength(8);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondBody.model).toBe('custom/free-model');
    expect(secondBody.response_format).toBeUndefined();
  });

  it('generates validated placement tests and batched review exercises', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: makePlacementJson() } }],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    exercises: [
                      {
                        itemId: 'item-1',
                        type: 'type_translation',
                        prompt: 'Translate one',
                        direction: 'native_to_target',
                        acceptedAnswers: ['eins'],
                        hint: 'Starts with e',
                        explanation: 'Eins means one.',
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200 }
        )
      );

    const service = createOpenRouterService(fetchMock as unknown as typeof fetch);

    const placement = await service.generatePlacementTest('sk-or-v1-test', {
      nativeLanguage: 'en',
      targetLanguage: 'de',
    });
    expect(placement).toHaveLength(12);

    const review = await service.generateReviewExercises('sk-or-v1-test', {
      nativeLanguage: 'en',
      targetLanguage: 'de',
      level: 'A1',
      items: [
        {
          itemId: 'item-1',
          term: 'eins',
          translation: 'one',
          example: 'Eins, zwei.',
          lastExerciseType: 'multiple_choice',
        },
      ],
    });
    expect(review).toHaveLength(1);
    expect(review[0].itemId).toBe('item-1');
  });
});
