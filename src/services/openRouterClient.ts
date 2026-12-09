import type { ZodType } from 'zod';
import { DEFAULT_OPENROUTER_MODEL } from '../domain/aiConfig';
import {
  GeneratedLessonWireSchema,
  LESSON_JSON_SCHEMA,
  PLACEMENT_JSON_SCHEMA,
  PlacementTestSchema,
  REVIEW_BATCH_JSON_SCHEMA,
  TUTOR_TURN_JSON_SCHEMA,
  TutorTurnResponseSchema,
  createReviewBatchWireSchema,
} from '../domain/schemas';
import { AiClientError, classifyAiError, type AiService } from './geminiClient';
import {
  buildLessonPrompts,
  buildPlacementPrompts,
  buildReviewPrompts,
  buildTurnCoachPrompts,
  stripCodeFences,
} from './prompts';

const OPENROUTER_KEY_URL = 'https://openrouter.ai/api/v1/key';
const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_VALIDATION_TIMEOUT_MS = 15_000;
const DEFAULT_GENERATION_TIMEOUT_MS = 45_000;

export interface OpenRouterServiceConfig {
  model?: string;
  validationTimeoutMs?: number;
  generationTimeoutMs?: number;
}

function getAttributionHeaders(): Record<string, string> {
  const referer =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://langmein.local';
  return {
    'HTTP-Referer': referer,
    'X-Title': 'LangMeIn',
  };
}

function makeNamedError(name: string, message: string): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  callerSignal?: AbortSignal
): Promise<Response> {
  if (callerSignal?.aborted) {
    throw makeNamedError('AbortError', 'Request cancelled.');
  }

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onCallerAbort: (() => void) | undefined;

  try {
    const racePromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(makeNamedError('TimeoutError', 'Request timed out.'));
      }, timeoutMs);

      if (callerSignal) {
        onCallerAbort = () => {
          controller.abort();
          reject(makeNamedError('AbortError', 'Request cancelled.'));
        };
        callerSignal.addEventListener('abort', onCallerAbort, { once: true });
      }
    });

    return await Promise.race([
      fetchImpl(url, { ...init, signal: controller.signal }),
      racePromise,
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    if (callerSignal && onCallerAbort) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }
}

function extractOpenRouterErrorDetail(rawText: string): string {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: { message?: string };
      message?: string;
    };
    if (parsed?.error?.message?.trim()) {
      return parsed.error.message.trim();
    }
    if (parsed?.message?.trim()) {
      return parsed.message.trim();
    }
  } catch {
    // Plain text response
  }
  return rawText.trim().slice(0, 200);
}

function toOpenRouterHttpError(status: number, rawText: string): AiClientError {
  const detail = extractOpenRouterErrorDetail(rawText);

  if (status === 401 || status === 403) {
    return new AiClientError(
      'UNAUTHORIZED',
      'Your OpenRouter API key looks invalid or lacks permission. Please check it in Settings.'
    );
  }
  if (status === 429) {
    return new AiClientError(
      'RATE_LIMITED',
      'OpenRouter rate limit or credit quota reached. Please wait or check your OpenRouter account.'
    );
  }

  return new AiClientError(
    'UNKNOWN',
    detail
      ? `OpenRouter error (${status}): ${detail}`
      : `OpenRouter request failed with status ${status}.`
  );
}

function classifyOpenRouterException(err: unknown): AiClientError {
  if (err instanceof AiClientError) {
    return err;
  }
  const classified = classifyAiError(err);
  if (classified.code === 'NETWORK') {
    return new AiClientError(
      'NETWORK',
      classified.userMessage.replace(/Gemini/g, 'OpenRouter'),
      err
    );
  }
  return classified;
}

function extractChatText(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return undefined;
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  const content = message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part &&
        typeof part === 'object' &&
        typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : ''
      )
      .join('');
  }
  return undefined;
}

async function postChatCompletion(
  fetchImpl: typeof fetch,
  params: {
    apiKey: string;
    model: string;
    systemInstruction: string;
    prompt: string;
    schemaName: string;
    jsonSchema: Record<string, unknown>;
    useStructuredFormat: boolean;
    timeoutMs: number;
  }
): Promise<{ text: string | undefined; usedStructuredFormat: boolean }> {
  const send = async (withSchema: boolean): Promise<Response> => {
    const userPrompt = withSchema
      ? params.prompt
      : `${params.prompt}\n\nReturn ONLY raw, valid JSON matching this JSON Schema (no extra text):\n${JSON.stringify(params.jsonSchema)}`;

    const body: Record<string, unknown> = {
      model: params.model,
      messages: [
        { role: 'system', content: params.systemInstruction },
        { role: 'user', content: userPrompt },
      ],
    };

    if (withSchema) {
      body.response_format = {
        type: 'json_schema',
        json_schema: {
          name: params.schemaName,
          strict: false,
          schema: params.jsonSchema,
        },
      };
    }

    return fetchWithTimeout(
      fetchImpl,
      OPENROUTER_CHAT_URL,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          'Content-Type': 'application/json',
          ...getAttributionHeaders(),
        },
        body: JSON.stringify(body),
      },
      params.timeoutMs
    );
  };

  let res = await send(params.useStructuredFormat);
  let usedStructured = params.useStructuredFormat;

  if (!res.ok) {
    const errText = await res.text();
    if (
      params.useStructuredFormat &&
      res.status === 400 &&
      /response_format|json_schema|json_object|structured/i.test(errText)
    ) {
      usedStructured = false;
      res = await send(false);
      if (!res.ok) {
        throw toOpenRouterHttpError(res.status, await res.text());
      }
    } else {
      throw toOpenRouterHttpError(res.status, errText);
    }
  }

  const json = (await res.json()) as unknown;
  return { text: extractChatText(json), usedStructuredFormat: usedStructured };
}

async function callOpenRouterWithSchemaRetry<T>(
  fetchImpl: typeof fetch,
  options: {
    apiKey: string;
    model: string;
    systemInstruction: string;
    prompt: string;
    schemaName: string;
    jsonSchema: Record<string, unknown>;
    zodSchema: ZodType<T>;
    timeoutMs: number;
  }
): Promise<T> {
  let lastParseReason = '';
  let useStructuredFormat = true;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const promptInput =
      attempt === 0
        ? options.prompt
        : `${options.prompt}\n\nYour previous JSON failed validation (${lastParseReason}). Fix every missing or invalid field and return strictly valid JSON matching the schema.`;

    let rawText: string | undefined;
    try {
      const response = await postChatCompletion(fetchImpl, {
        apiKey: options.apiKey,
        model: options.model,
        systemInstruction: options.systemInstruction,
        prompt: promptInput,
        schemaName: options.schemaName,
        jsonSchema: options.jsonSchema,
        useStructuredFormat,
        timeoutMs: options.timeoutMs,
      });
      useStructuredFormat = response.usedStructuredFormat;
      rawText = response.text;
    } catch (err) {
      throw classifyOpenRouterException(err);
    }

    try {
      if (!rawText) {
        lastParseReason = 'empty response content';
        continue;
      }
      const parsedJson = JSON.parse(stripCodeFences(rawText));
      const result = options.zodSchema.safeParse(parsedJson);
      if (result.success) {
        return result.data;
      }
      lastParseReason = result.error.issues
        .slice(0, 4)
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ');
    } catch (err) {
      lastParseReason =
        err instanceof Error ? err.message : 'invalid JSON syntax';
    }
  }

  throw new AiClientError(
    'INVALID_RESPONSE',
    'OpenRouter returned an unexpected format twice. Please try again.'
  );
}

export function createOpenRouterService(
  fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args),
  config: OpenRouterServiceConfig = {}
): AiService {
  const model = config.model?.trim() || DEFAULT_OPENROUTER_MODEL;
  const validationTimeoutMs =
    config.validationTimeoutMs ?? DEFAULT_VALIDATION_TIMEOUT_MS;
  const generationTimeoutMs =
    config.generationTimeoutMs ?? DEFAULT_GENERATION_TIMEOUT_MS;

  return {
    async validateApiKey(apiKey: string, options?: { signal?: AbortSignal }) {
      const trimmed = apiKey.trim();
      if (!trimmed) {
        return {
          ok: false,
          error: new AiClientError(
            'UNAUTHORIZED',
            'Please enter an OpenRouter API key.'
          ),
        };
      }

      try {
        const res = await fetchWithTimeout(
          fetchImpl,
          OPENROUTER_KEY_URL,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${trimmed}`,
              ...getAttributionHeaders(),
            },
          },
          validationTimeoutMs,
          options?.signal
        );

        if (!res.ok) {
          return {
            ok: false,
            error: toOpenRouterHttpError(res.status, await res.text()),
          };
        }

        return { ok: true };
      } catch (err) {
        return { ok: false, error: classifyOpenRouterException(err) };
      }
    },

    async generatePlacementTest(apiKey, { nativeLanguage, targetLanguage }) {
      const { systemInstruction, prompt } = buildPlacementPrompts({
        nativeLanguage,
        targetLanguage,
      });

      const data = await callOpenRouterWithSchemaRetry(fetchImpl, {
        apiKey: apiKey.trim(),
        model,
        systemInstruction,
        prompt,
        schemaName: 'placement_test',
        jsonSchema: PLACEMENT_JSON_SCHEMA,
        zodSchema: PlacementTestSchema,
        timeoutMs: generationTimeoutMs,
      });

      return data.questions;
    },

    async generateLesson(
      apiKey,
      { nativeLanguage, targetLanguage, level, topic, existingTerms = [] }
    ) {
      const { systemInstruction, prompt } = buildLessonPrompts({
        nativeLanguage,
        targetLanguage,
        level,
        topic,
        existingTerms,
      });

      return callOpenRouterWithSchemaRetry(fetchImpl, {
        apiKey: apiKey.trim(),
        model,
        systemInstruction,
        prompt,
        schemaName: 'lesson_bundle',
        jsonSchema: LESSON_JSON_SCHEMA,
        zodSchema: GeneratedLessonWireSchema,
        timeoutMs: generationTimeoutMs,
      });
    },

    async generateReviewExercises(
      apiKey,
      { nativeLanguage, targetLanguage, level, items }
    ) {
      if (items.length === 0) return [];

      const { systemInstruction, prompt } = buildReviewPrompts({
        nativeLanguage,
        targetLanguage,
        level,
        items,
      });

      return callOpenRouterWithSchemaRetry(fetchImpl, {
        apiKey: apiKey.trim(),
        model,
        systemInstruction,
        prompt,
        schemaName: 'review_batch',
        jsonSchema: REVIEW_BATCH_JSON_SCHEMA,
        zodSchema: createReviewBatchWireSchema(items.map((i) => i.itemId)),
        timeoutMs: generationTimeoutMs,
      });
    },

    async chatTutorTurn(apiKey, params) {
      const { systemInstruction, prompt } = buildTurnCoachPrompts(params);
      return callOpenRouterWithSchemaRetry(fetchImpl, {
        apiKey: apiKey.trim(),
        model,
        systemInstruction,
        prompt,
        schemaName: 'tutor_turn',
        jsonSchema: TUTOR_TURN_JSON_SCHEMA,
        zodSchema: TutorTurnResponseSchema,
        timeoutMs: generationTimeoutMs,
      });
    },
  };
}
