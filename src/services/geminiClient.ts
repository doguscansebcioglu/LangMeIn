import { GoogleGenAI } from '@google/genai';
import type { ZodType } from 'zod';
import { getLanguageInfo } from '../domain/languages';
import {
  GeneratedLessonWireSchema,
  LESSON_JSON_SCHEMA,
  PLACEMENT_JSON_SCHEMA,
  PlacementTestSchema,
  REVIEW_BATCH_JSON_SCHEMA,
  createReviewBatchWireSchema,
} from '../domain/schemas';
import type {
  CefrLevel,
  ExercisePayload,
  ExerciseType,
  GeneratedLesson,
  LanguageCode,
  PlacementQuestion,
} from '../domain/types';

export const GEMINI_MODEL = 'gemini-3.8-flash';
const DEFAULT_VALIDATION_TIMEOUT_MS = 15_000;
const DEFAULT_GENERATION_TIMEOUT_MS = 45_000;

export type AiErrorCode =
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN';

export class AiClientError extends Error {
  readonly code: AiErrorCode;
  readonly userMessage: string;

  constructor(code: AiErrorCode, userMessage: string, cause?: unknown) {
    super(userMessage);
    this.name = 'AiClientError';
    this.code = code;
    this.userMessage = userMessage;
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

export interface ReviewGenerationItem {
  itemId: string;
  term: string;
  translation: string;
  romanization?: string;
  example: string;
  lastExerciseType?: ExerciseType;
}

export interface AiService {
  validateApiKey(
    apiKey: string,
    options?: { signal?: AbortSignal }
  ): Promise<{ ok: true } | { ok: false; error: AiClientError }>;
  generatePlacementTest(
    apiKey: string,
    params: { nativeLanguage: LanguageCode; targetLanguage: LanguageCode }
  ): Promise<PlacementQuestion[]>;
  generateLesson(
    apiKey: string,
    params: {
      nativeLanguage: LanguageCode;
      targetLanguage: LanguageCode;
      level: CefrLevel;
      topic: string;
      existingTerms?: string[];
    }
  ): Promise<GeneratedLesson>;
  generateReviewExercises(
    apiKey: string,
    params: {
      nativeLanguage: LanguageCode;
      targetLanguage: LanguageCode;
      level: CefrLevel;
      items: ReviewGenerationItem[];
    }
  ): Promise<
    Array<{ itemId: string; type: ExerciseType; payload: ExercisePayload }>
  >;
}

export interface MinimalInteractionParams {
  model: string;
  input: string;
  store?: boolean;
  automatic_continuation?: boolean;
  generation_config?: {
    thinking_level?: string;
    max_output_tokens?: number;
  };
  system_instruction?: string;
  response_format?: {
    type: 'text';
    mime_type: 'application/json';
    schema?: Record<string, unknown>;
  };
}

export interface MinimalRequestOptions {
  timeout?: number;
  maxRetries?: number;
  signal?: AbortSignal;
}

export interface MinimalGenAIClient {
  interactions: {
    create(
      params: MinimalInteractionParams,
      options?: MinimalRequestOptions
    ): Promise<{ output_text?: string }>;
  };
}

export type GenAIClientFactory = (apiKey: string) => MinimalGenAIClient;

export interface GeminiServiceConfig {
  validationTimeoutMs?: number;
  generationTimeoutMs?: number;
}

function serializeBody(body: unknown): string {
  if (typeof body === 'string') return body;
  if (body && typeof body === 'object') {
    try {
      return JSON.stringify(body);
    } catch {
      return '';
    }
  }
  return '';
}

function extractApiErrorMessage(rawBody: unknown): string | undefined {
  let parsed: unknown = rawBody;
  if (typeof rawBody === 'string') {
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return undefined;
    }
  }

  const candidate = Array.isArray(parsed) ? parsed[0] : parsed;
  if (candidate && typeof candidate === 'object') {
    const errObj = (candidate as Record<string, unknown>).error;
    if (errObj && typeof errObj === 'object') {
      const msg = (errObj as Record<string, unknown>).message;
      if (typeof msg === 'string' && msg.trim()) {
        return msg.trim();
      }
    }
    const directMsg = (candidate as Record<string, unknown>).message;
    if (typeof directMsg === 'string' && directMsg.trim()) {
      return directMsg.trim();
    }
  }

  return undefined;
}

export function classifyAiError(err: unknown): AiClientError {
  if (err instanceof AiClientError) {
    return err;
  }

  const record =
    typeof err === 'object' && err !== null
      ? (err as Record<string, unknown>)
      : {};
  const causeRecord =
    typeof record.cause === 'object' && record.cause !== null
      ? (record.cause as Record<string, unknown>)
      : {};

  const errorName =
    typeof record.name === 'string'
      ? record.name
      : err instanceof Error
        ? err.name
        : '';
  const causeName =
    typeof causeRecord.name === 'string' ? causeRecord.name : '';

  const status =
    typeof record.status === 'number'
      ? record.status
      : typeof record.statusCode === 'number'
        ? record.statusCode
        : typeof causeRecord.status === 'number'
          ? causeRecord.status
          : undefined;

  const message =
    err instanceof Error
      ? err.message
      : typeof record.message === 'string'
        ? record.message
        : String(err);
  const causeMessage =
    typeof causeRecord.message === 'string' ? causeRecord.message : '';
  const rawBody = record.body ?? causeRecord.body;
  const bodyText = serializeBody(rawBody);
  const extractedApiMessage = extractApiErrorMessage(rawBody);

  const searchable = `${message}\n${causeMessage}\n${bodyText}`.toLowerCase();

  if (
    errorName === 'TimeoutError' ||
    errorName === 'RequestTimeoutError' ||
    errorName === 'ContinuationTimeoutError' ||
    causeName === 'TimeoutError' ||
    searchable.includes('timed out') ||
    searchable.includes('timeout')
  ) {
    return new AiClientError(
      'NETWORK',
      'Request to Gemini timed out. Check your connection and try again.',
      err
    );
  }

  if (
    errorName === 'AbortError' ||
    errorName === 'RequestAbortedError' ||
    errorName === 'APIUserAbortError' ||
    causeName === 'AbortError'
  ) {
    return new AiClientError('NETWORK', 'Request cancelled.', err);
  }

  if (
    status === 401 ||
    status === 403 ||
    searchable.includes('api_key_invalid') ||
    searchable.includes('api key not valid') ||
    searchable.includes('unauthenticated') ||
    searchable.includes('permission_denied') ||
    searchable.includes('unauthorized')
  ) {
    return new AiClientError(
      'UNAUTHORIZED',
      'Your Gemini API key looks invalid or lacks permission. Please check it in Settings.',
      err
    );
  }

  if (
    status === 429 ||
    searchable.includes('resource_exhausted') ||
    searchable.includes('rate limit') ||
    searchable.includes('quota')
  ) {
    return new AiClientError(
      'RATE_LIMITED',
      'Gemini API rate limit or quota reached. Please wait a moment or check your key quota.',
      err
    );
  }

  if (
    searchable.includes('failed to fetch') ||
    searchable.includes('network') ||
    searchable.includes('err_internet_disconnected') ||
    searchable.includes('offline') ||
    searchable.includes('econn')
  ) {
    return new AiClientError(
      'NETWORK',
      'Could not reach the Gemini API. Check your internet connection — offline reviews remain available.',
      err
    );
  }

  if (extractedApiMessage) {
    return new AiClientError(
      'UNKNOWN',
      `Gemini error: ${extractedApiMessage}`,
      err
    );
  }

  return new AiClientError(
    'UNKNOWN',
    'Gemini could not complete this request right now. Please try again.',
    err
  );
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function defaultClientFactory(apiKey: string): MinimalGenAIClient {
  return new GoogleGenAI({ apiKey }) as unknown as MinimalGenAIClient;
}

function makeNamedError(name: string, message: string): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

async function withTimeoutAndAbort<T>(
  runner: (options: MinimalRequestOptions) => Promise<T>,
  config: { timeoutMs: number; maxRetries: number; signal?: AbortSignal }
): Promise<T> {
  if (config.signal?.aborted) {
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
      }, config.timeoutMs + 1000);

      if (config.signal) {
        onCallerAbort = () => {
          controller.abort();
          reject(makeNamedError('AbortError', 'Request cancelled.'));
        };
        config.signal.addEventListener('abort', onCallerAbort, { once: true });
      }
    });

    return await Promise.race([
      runner({
        timeout: config.timeoutMs,
        maxRetries: config.maxRetries,
        signal: controller.signal,
      }),
      racePromise,
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    if (config.signal && onCallerAbort) {
      config.signal.removeEventListener('abort', onCallerAbort);
    }
  }
}

async function callWithSchemaRetry<T>(
  client: MinimalGenAIClient,
  options: {
    systemInstruction: string;
    prompt: string;
    jsonSchema: Record<string, unknown>;
    zodSchema: ZodType<T>;
    timeoutMs: number;
  }
): Promise<T> {
  let lastParseReason = '';

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const promptInput =
      attempt === 0
        ? options.prompt
        : `${options.prompt}\n\nYour previous JSON failed validation (${lastParseReason}). Fix every missing or invalid field and return strictly valid JSON matching the schema.`;

    let rawText: string | undefined;
    try {
      const response = await withTimeoutAndAbort(
        (reqOpts) =>
          client.interactions.create(
            {
              model: GEMINI_MODEL,
              input: promptInput,
              store: false,
              generation_config: {
                thinking_level: 'low',
              },
              system_instruction: options.systemInstruction,
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: options.jsonSchema,
              },
            },
            reqOpts
          ),
        { timeoutMs: options.timeoutMs, maxRetries: 1 }
      );
      rawText = response.output_text;
    } catch (err) {
      throw classifyAiError(err);
    }

    try {
      if (!rawText) {
        lastParseReason = 'empty output_text';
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
    'Gemini returned an unexpected format twice. Please try again.'
  );
}

function buildJapaneseInstruction(targetLanguage: LanguageCode): string {
  if (targetLanguage !== 'ja') return '';
  return (
    ' Because the target language is Japanese, ALWAYS include romaji in "romanization" on every item, ' +
    'and whenever the expected answer in type_translation, fill_blank, or listening is Japanese, ' +
    'include kanji (if applicable), hiragana/katakana, AND romaji variants in "acceptedAnswers" so learners without a Japanese keyboard can answer in romaji.'
  );
}

export function createGeminiService(
  clientFactory: GenAIClientFactory = defaultClientFactory,
  config: GeminiServiceConfig = {}
): AiService {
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
            'Please enter a Gemini API key.'
          ),
        };
      }

      try {
        const client = clientFactory(trimmed);
        await withTimeoutAndAbort(
          (reqOpts) =>
            client.interactions.create(
              {
                model: GEMINI_MODEL,
                input: 'Reply with OK.',
                store: false,
                automatic_continuation: false,
                generation_config: {
                  thinking_level: 'minimal',
                  max_output_tokens: 16,
                },
              },
              reqOpts
            ),
          {
            timeoutMs: validationTimeoutMs,
            maxRetries: 0,
            signal: options?.signal,
          }
        );
        return { ok: true };
      } catch (err) {
        return { ok: false, error: classifyAiError(err) };
      }
    },

    async generatePlacementTest(apiKey, { nativeLanguage, targetLanguage }) {
      const nativeInfo = getLanguageInfo(nativeLanguage);
      const targetInfo = getLanguageInfo(targetLanguage);

      const systemInstruction =
        `You are an expert language assessment designer. Create CEFR placement questions testing ${targetInfo.name} ` +
        `for a speaker whose native language is ${nativeInfo.name}. Write all prompts and explanations in ${nativeInfo.name}.`;

      const prompt =
        `Generate exactly 12 multiple-choice placement questions for ${targetInfo.name} (learner native language: ${nativeInfo.name}).\n` +
        `Order them strictly: 2 for A1, 2 for A2, 2 for B1, 2 for B2, 2 for C1, 2 for C2.\n` +
        `Each question must have exactly 4 distinct options, a valid correctIndex (0..3), and a concise 1-sentence explanation in ${nativeInfo.name}.`;

      const data = await callWithSchemaRetry(clientFactory(apiKey.trim()), {
        systemInstruction,
        prompt,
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
      const nativeInfo = getLanguageInfo(nativeLanguage);
      const targetInfo = getLanguageInfo(targetLanguage);

      const systemInstruction =
        `You are an expert ${targetInfo.name} teacher designing active-recall exercises for a ${nativeInfo.name} speaker at CEFR ${level}. ` +
        `Write every prompt, hint, and explanation in ${nativeInfo.name}. Never give away the answer inside "hint".` +
        buildJapaneseInstruction(targetLanguage);

      const avoidList =
        existingTerms.length > 0
          ? `\nAvoid repeating these already-learned terms if possible: ${existingTerms.slice(0, 30).join(', ')}.`
          : '';

      const prompt =
        `Create a ${level} ${targetInfo.name} lesson on topic "${topic}" for a ${nativeInfo.name} speaker.${avoidList}\n` +
        `Requirements:\n` +
        `1. "items": exactly 8 useful vocabulary words/phrases (term in ${targetInfo.name}, translation in ${nativeInfo.name}, example sentence in ${targetInfo.name}).\n` +
        `2. "exercises": exactly 10 exercises.\n` +
        `   - Every itemIndex (0 through 7) MUST be targeted by at least 1 exercise.\n` +
        `   - Mix ALL 4 exercise types so each appears at least once: "multiple_choice", "type_translation", "fill_blank", "listening".\n` +
        `   - For "multiple_choice": 4 options + correctIndex (0..3).\n` +
        `   - For "type_translation": prompt, direction ("native_to_target" or "target_to_native"), acceptedAnswers (1+ variants).\n` +
        `   - For "fill_blank": prompt, sentenceWithBlank containing literal "___", acceptedAnswers.\n` +
        `   - For "listening": spokenText (short ${targetInfo.name} word/phrase to speak aloud), fallbackPrompt (a ${nativeInfo.name} translation prompt used if device lacks speech voice), acceptedAnswers (in ${targetInfo.name}).`;

      return callWithSchemaRetry(clientFactory(apiKey.trim()), {
        systemInstruction,
        prompt,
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

      const nativeInfo = getLanguageInfo(nativeLanguage);
      const targetInfo = getLanguageInfo(targetLanguage);

      const systemInstruction =
        `You are an expert ${targetInfo.name} teacher writing fresh spaced-repetition review exercises for a ${nativeInfo.name} speaker at CEFR ${level}. ` +
        `Write every prompt, hint, and explanation in ${nativeInfo.name}. Never give away the answer inside "hint".` +
        buildJapaneseInstruction(targetLanguage);

      const itemLines = items
        .map(
          (item) =>
            `- itemId="${item.itemId}" | term="${item.term}" | translation="${item.translation}"${item.romanization ? ` | romanization="${item.romanization}"` : ''} | avoidType="${item.lastExerciseType ?? 'none'}"`
        )
        .join('\n');

      const prompt =
        `Generate exactly ONE fresh exercise for each vocabulary item below.\n` +
        `Return the exact "itemId" for each item, and choose an exercise type DIFFERENT from "avoidType" whenever possible.\n` +
        `Use valid fields for each type ("multiple_choice", "type_translation", "fill_blank" with "___", or "listening" with spokenText/fallbackPrompt).\n` +
        `Items:\n${itemLines}`;

      return callWithSchemaRetry(clientFactory(apiKey.trim()), {
        systemInstruction,
        prompt,
        jsonSchema: REVIEW_BATCH_JSON_SCHEMA,
        zodSchema: createReviewBatchWireSchema(items.map((i) => i.itemId)),
        timeoutMs: generationTimeoutMs,
      });
    },
  };
}
