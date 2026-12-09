import { describe, expect, it, vi } from 'vitest';
import {
  AiClientError,
  classifyAiError,
  createGeminiService,
} from '../geminiClient';

function makeValidLessonJson() {
  const items = Array.from({ length: 8 }, (_, i) => ({
    term: `term-${i}`,
    translation: `trans-${i}`,
    romanization: `roma-${i}`,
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
      title: 'Daily Chat',
      setting: 'At a cafe',
      lines: [
        { speaker: 'Tutor', text: 'term-0', translation: 'trans-0', romanization: 'roma-0' },
        { speaker: 'Alex', text: 'term-1', translation: 'trans-1' },
        { speaker: 'Tutor', text: 'term-2', translation: 'trans-2' },
        { speaker: 'Alex', text: 'term-3', translation: 'trans-3' },
      ],
    },
    teachingNotes: {
      overview: 'Overview in English.',
      patterns: [
        { title: 'Pattern 1', explanation: 'Use politely.', example: 'Example 0.' },
      ],
      culturalTip: 'Greet before ordering.',
    },
    roleplayPrompt: {
      scenario: 'Cafe order',
      teacherRole: 'Barista',
      learnerGoal: 'Order politely',
    },
    items,
    exercises,
  });
}

describe('createGeminiService', () => {
  it('calls interactions.create with gemini-3.8-flash and store: false, retrying once on invalid schema', async () => {
    const createMock = vi
      .fn()
      .mockResolvedValueOnce({ output_text: JSON.stringify({ items: [], exercises: [] }) })
      .mockResolvedValueOnce({ output_text: makeValidLessonJson() });

    const service = createGeminiService(() => ({
      interactions: { create: createMock },
    }));

    const lesson = await service.generateLesson('test-key', {
      nativeLanguage: 'en',
      targetLanguage: 'ja',
      level: 'A1',
      topic: 'Greetings',
    });

    expect(lesson.items).toHaveLength(8);
    expect(lesson.exercises).toHaveLength(10);
    expect(createMock).toHaveBeenCalledTimes(2);
    for (const call of createMock.mock.calls) {
      expect(call[0].model).toBe('gemini-3.8-flash');
      expect(call[0].store).toBe(false);
      expect(call[0].response_format?.mime_type).toBe('application/json');
    }
  });

  it('uses configurable Gemini free-tier model when provided in config', async () => {
    const createMock = vi
      .fn()
      .mockResolvedValueOnce({ output_text: makeValidLessonJson() });

    const service = createGeminiService(
      () => ({ interactions: { create: createMock } }),
      { model: 'gemini-3.5-flash-lite' }
    );

    await service.generateLesson('test-key', {
      nativeLanguage: 'en',
      targetLanguage: 'es',
      level: 'A2',
      topic: 'Travel',
    });

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-3.5-flash-lite',
        store: false,
      }),
      expect.any(Object)
    );
  });

  it('throws INVALID_RESPONSE when both attempts fail schema validation', async () => {
    const createMock = vi
      .fn()
      .mockResolvedValue({ output_text: 'not valid json' });

    const service = createGeminiService(() => ({
      interactions: { create: createMock },
    }));

    await expect(
      service.generateLesson('test-key', {
        nativeLanguage: 'en',
        targetLanguage: 'es',
        level: 'A1',
        topic: 'Food',
      })
    ).rejects.toMatchObject({
      name: 'AiClientError',
      code: 'INVALID_RESPONSE',
    });
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('maps unauthorized (401) and rate-limit (429) errors without retrying', async () => {
    const authErr = Object.assign(new Error('API_KEY_INVALID'), { status: 401 });
    const createAuthFail = vi.fn().mockRejectedValue(authErr);
    const authService = createGeminiService(() => ({
      interactions: { create: createAuthFail },
    }));

    const valRes = await authService.validateApiKey('bad-key');
    expect(valRes.ok).toBe(false);
    if (!valRes.ok) {
      expect(valRes.error).toBeInstanceOf(AiClientError);
      expect(valRes.error.code).toBe('UNAUTHORIZED');
    }

    const rateErr = Object.assign(new Error('RESOURCE_EXHAUSTED quota'), { status: 429 });
    const createRateFail = vi.fn().mockRejectedValue(rateErr);
    const rateService = createGeminiService(() => ({
      interactions: { create: createRateFail },
    }));

    await expect(
      rateService.generatePlacementTest('key', {
        nativeLanguage: 'en',
        targetLanguage: 'de',
      })
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(createRateFail).toHaveBeenCalledTimes(1);
  });

  it('validates a working API key with gemini-3.8-flash, minimal thinking, no continuation, and fast timeout options', async () => {
    const createMock = vi.fn().mockResolvedValue({
      output_text: 'OK',
    });
    const service = createGeminiService(() => ({
      interactions: { create: createMock },
    }));

    const result = await service.validateApiKey('valid-key');
    expect(result).toEqual({ ok: true });
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-3.8-flash',
        store: false,
        automatic_continuation: false,
        generation_config: {
          thinking_level: 'minimal',
          max_output_tokens: 16,
        },
      }),
      expect.objectContaining({
        timeout: 15000,
        maxRetries: 0,
        signal: expect.any(AbortSignal),
      })
    );
  });

  it('times out cleanly instead of hanging during validateApiKey', async () => {
    const neverResolving = vi.fn(() => new Promise<{ output_text?: string }>(() => {}));
    const service = createGeminiService(
      () => ({ interactions: { create: neverResolving } }),
      { validationTimeoutMs: 40 }
    );

    const result = await service.validateApiKey('valid-key');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('NETWORK');
      expect(result.error.userMessage).toMatch(/timed out/i);
    }
  });

  it('classifies BadRequestError 400 with API_KEY_INVALID inside body as UNAUTHORIZED and surfaces extracted API errors', () => {
    const sdkBadKeyErr = Object.assign(
      new Error('400 API error occurred: {"httpMeta":{"response":{},"request":{}}}'),
      {
        status: 400,
        body: JSON.stringify([
          {
            error: {
              code: 400,
              message: 'API key not valid. Please pass a valid API key.',
              status: 'INVALID_ARGUMENT',
              details: [
                {
                  '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
                  reason: 'API_KEY_INVALID',
                },
              ],
            },
          },
        ]),
      }
    );
    const classifiedKey = classifyAiError(sdkBadKeyErr);
    expect(classifiedKey.code).toBe('UNAUTHORIZED');

    const sdkOtherErr = Object.assign(
      new Error('404 API error occurred: {"httpMeta":{"response":{},"request":{}}}'),
      {
        status: 404,
        body: JSON.stringify({
          error: {
            code: 404,
            message: 'Model gemini-3.8-flash not available on this endpoint.',
            status: 'NOT_FOUND',
          },
        }),
      }
    );
    const classifiedOther = classifyAiError(sdkOtherErr);
    expect(classifiedOther.code).toBe('UNKNOWN');
    expect(classifiedOther.userMessage).toContain(
      'Model gemini-3.8-flash not available on this endpoint.'
    );
  });
});
