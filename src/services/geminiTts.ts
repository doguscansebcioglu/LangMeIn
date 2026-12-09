import { GoogleGenAI } from '@google/genai';
import type { LangMeInDB } from '../db/database';
import { getCachedAudio, putCachedAudio } from '../db/repository';
import { DEFAULT_TTS_VOICE, GEMINI_TTS_MODEL } from '../domain/aiConfig';
import type { LanguageCode } from '../domain/types';
import { speakText } from './speech';

export interface TtsClient {
  interactions: {
    create(params: {
      model: string;
      input: string;
      store?: boolean;
      response_format: { type: 'audio' };
      generation_config?: {
        speech_config?: Array<{ voice: string }>;
      };
    }): Promise<{
      output_audio?: { data?: string; mime_type?: string };
    }>;
  };
}

export interface SpeakWithFallbackParams {
  text: string;
  langCode: LanguageCode;
  geminiApiKey: string | null | undefined;
  ttsEnabled: boolean;
  ttsVoice?: string;
  isOnline: boolean;
  rate?: number;
}

export interface SpeakWithFallbackDeps {
  clientFactory?: (apiKey: string) => TtsClient;
  playAudioClip?: (mimeType: string, base64Data: string) => Promise<boolean>;
  speakFallback?: (text: string, langCode: LanguageCode, rate: number) => boolean;
}

export type AudioPlaybackSource = 'cache' | 'gemini-tts' | 'web-speech' | 'none';

let activeAudioElement: HTMLAudioElement | null = null;

export function stopActiveAudioClip(): void {
  if (activeAudioElement) {
    activeAudioElement.pause();
    activeAudioElement.src = '';
    activeAudioElement = null;
  }
}

async function defaultPlayAudioClip(
  mimeType: string,
  base64Data: string
): Promise<boolean> {
  if (typeof Audio === 'undefined') return false;
  stopActiveAudioClip();
  const audio = new Audio(`data:${mimeType};base64,${base64Data}`);
  activeAudioElement = audio;
  await audio.play();
  return true;
}

function defaultTtsClientFactory(apiKey: string): TtsClient {
  return new GoogleGenAI({ apiKey }) as unknown as TtsClient;
}

export function buildAudioCacheKey(
  langCode: LanguageCode,
  voice: string,
  text: string
): string {
  return `${langCode}:${voice}:${text.trim()}`;
}

/**
 * Plays natural lesson audio via:
 * 1) IndexedDB cached Gemini WAV clip (works offline too),
 * 2) Gemini `gemini-3.8-flash-lite-tts` when online with a Gemini key & enabled,
 * 3) Silent fallback to browser Web Speech API when offline/unconfigured/on error.
 */
export async function speakWithFallback(
  db: LangMeInDB,
  params: SpeakWithFallbackParams,
  deps: SpeakWithFallbackDeps = {}
): Promise<AudioPlaybackSource> {
  const trimmedText = params.text.trim();
  if (!trimmedText) return 'none';

  const voice = params.ttsVoice?.trim() || DEFAULT_TTS_VOICE;
  const rate = params.rate ?? 1;
  const playClip = deps.playAudioClip ?? defaultPlayAudioClip;
  const fallbackSpeak = deps.speakFallback ?? speakText;
  const cacheKey = buildAudioCacheKey(params.langCode, voice, trimmedText);

  if (params.ttsEnabled) {
    try {
      const cached = await getCachedAudio(db, cacheKey);
      if (cached) {
        const played = await playClip(cached.mimeType, cached.base64Data);
        if (played) return 'cache';
      }
    } catch {
      // Fall through to live TTS or Web Speech fallback.
    }
  }

  const cleanKey = params.geminiApiKey?.trim();
  if (params.ttsEnabled && params.isOnline && cleanKey) {
    try {
      const client = (deps.clientFactory ?? defaultTtsClientFactory)(cleanKey);
      const interaction = await client.interactions.create({
        model: GEMINI_TTS_MODEL,
        input: trimmedText,
        store: false,
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ voice }],
        },
      });

      const base64Data = interaction.output_audio?.data;
      const mimeType = interaction.output_audio?.mime_type || 'audio/wav';
      if (base64Data) {
        await putCachedAudio(db, {
          key: cacheKey,
          mimeType,
          base64Data,
          createdAt: Date.now(),
        });
        const played = await playClip(mimeType, base64Data);
        if (played) return 'gemini-tts';
      }
    } catch {
      // Silently fall back to Web Speech so lessons never block on TTS quota/errors.
    }
  }

  return fallbackSpeak(trimmedText, params.langCode, rate)
    ? 'web-speech'
    : 'none';
}
