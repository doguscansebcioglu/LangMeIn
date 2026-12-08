import { getLanguageInfo } from '../domain/languages';
import type { CefrLevel, ExerciseType, LanguageCode } from '../domain/types';

export interface ReviewPromptItem {
  itemId: string;
  term: string;
  translation: string;
  romanization?: string;
  example: string;
  lastExerciseType?: ExerciseType;
}

export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export function buildJapaneseInstruction(targetLanguage: LanguageCode): string {
  if (targetLanguage !== 'ja') return '';
  return (
    ' Because the target language is Japanese, ALWAYS include romaji in "romanization" on every item, ' +
    'and whenever the expected answer in type_translation, fill_blank, or listening is Japanese, ' +
    'include kanji (if applicable), hiragana/katakana, AND romaji variants in "acceptedAnswers" so learners without a Japanese keyboard can answer in romaji.'
  );
}

export function buildPlacementPrompts(params: {
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
}): { systemInstruction: string; prompt: string } {
  const nativeInfo = getLanguageInfo(params.nativeLanguage);
  const targetInfo = getLanguageInfo(params.targetLanguage);

  const systemInstruction =
    `You are an expert language assessment designer. Create CEFR placement questions testing ${targetInfo.name} ` +
    `for a speaker whose native language is ${nativeInfo.name}. Write all prompts and explanations in ${nativeInfo.name}.`;

  const prompt =
    `Generate exactly 12 multiple-choice placement questions for ${targetInfo.name} (learner native language: ${nativeInfo.name}).\n` +
    `Order them strictly: 2 for A1, 2 for A2, 2 for B1, 2 for B2, 2 for C1, 2 for C2.\n` +
    `Each question must have exactly 4 distinct options, a valid correctIndex (0..3), and a concise 1-sentence explanation in ${nativeInfo.name}.`;

  return { systemInstruction, prompt };
}

export function buildLessonPrompts(params: {
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  topic: string;
  existingTerms?: string[];
}): { systemInstruction: string; prompt: string } {
  const nativeInfo = getLanguageInfo(params.nativeLanguage);
  const targetInfo = getLanguageInfo(params.targetLanguage);
  const existingTerms = params.existingTerms ?? [];

  const systemInstruction =
    `You are an expert ${targetInfo.name} teacher designing active-recall exercises for a ${nativeInfo.name} speaker at CEFR ${params.level}. ` +
    `Write every prompt, hint, and explanation in ${nativeInfo.name}. Never give away the answer inside "hint".` +
    buildJapaneseInstruction(params.targetLanguage);

  const avoidList =
    existingTerms.length > 0
      ? `\nAvoid repeating these already-learned terms if possible: ${existingTerms.slice(0, 30).join(', ')}.`
      : '';

  const prompt =
    `Create a ${params.level} ${targetInfo.name} lesson on topic "${params.topic}" for a ${nativeInfo.name} speaker.${avoidList}\n` +
    `Requirements:\n` +
    `1. "items": exactly 8 useful vocabulary words/phrases (term in ${targetInfo.name}, translation in ${nativeInfo.name}, example sentence in ${targetInfo.name}).\n` +
    `2. "exercises": exactly 10 exercises.\n` +
    `   - Every itemIndex (0 through 7) MUST be targeted by at least 1 exercise.\n` +
    `   - Mix ALL 4 exercise types so each appears at least once: "multiple_choice", "type_translation", "fill_blank", "listening".\n` +
    `   - For "multiple_choice": 4 options + correctIndex (0..3).\n` +
    `   - For "type_translation": prompt, direction ("native_to_target" or "target_to_native"), acceptedAnswers (1+ variants).\n` +
    `   - For "fill_blank": prompt, sentenceWithBlank containing literal "___", acceptedAnswers.\n` +
    `   - For "listening": spokenText (short ${targetInfo.name} word/phrase to speak aloud), fallbackPrompt (a ${nativeInfo.name} translation prompt used if device lacks speech voice), acceptedAnswers (in ${targetInfo.name}).`;

  return { systemInstruction, prompt };
}

export function buildReviewPrompts(params: {
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  items: ReviewPromptItem[];
}): { systemInstruction: string; prompt: string } {
  const nativeInfo = getLanguageInfo(params.nativeLanguage);
  const targetInfo = getLanguageInfo(params.targetLanguage);

  const systemInstruction =
    `You are an expert ${targetInfo.name} teacher writing fresh spaced-repetition review exercises for a ${nativeInfo.name} speaker at CEFR ${params.level}. ` +
    `Write every prompt, hint, and explanation in ${nativeInfo.name}. Never give away the answer inside "hint".` +
    buildJapaneseInstruction(params.targetLanguage);

  const itemLines = params.items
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

  return { systemInstruction, prompt };
}
