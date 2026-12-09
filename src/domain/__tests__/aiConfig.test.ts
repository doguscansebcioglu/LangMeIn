import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_TTS_VOICE,
  GEMINI_LIVE_MODEL,
  GEMINI_PRESET_MODELS,
  GEMINI_TTS_MODEL,
  TTS_VOICE_PRESETS,
  getActiveApiKey,
  getGeminiVoiceKey,
  getProfileAiProvider,
  getProfileGeminiModel,
  getProfileTtsVoice,
  hasGeminiVoiceKey,
  isProfileTtsEnabled,
} from '../aiConfig';
import type { Profile } from '../types';

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'p1',
    name: 'Test',
    nativeLanguage: 'en',
    apiKey: null,
    createdAt: 1000,
    ...overrides,
  };
}

describe('aiConfig v2 helpers', () => {
  it('exposes verified Gemini free-tier models, Live model, TTS model, and voices', () => {
    expect(DEFAULT_GEMINI_MODEL).toBe('gemini-3.8-flash');
    expect(GEMINI_LIVE_MODEL).toBe('gemini-3.8-live');
    expect(GEMINI_TTS_MODEL).toBe('gemini-3.8-flash-lite-tts');
    expect(DEFAULT_TTS_VOICE).toBe('Sulafat');
    expect(GEMINI_PRESET_MODELS.map((m) => m.id)).toEqual([
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ]);
    expect(TTS_VOICE_PRESETS.map((v) => v.id)).toEqual([
      'Sulafat',
      'Kore',
      'Puck',
      'Achernar',
    ]);
  });

  it('resolves Gemini model, TTS preferences, and hybrid Gemini voice key', () => {
    const empty = makeProfile();
    expect(getProfileAiProvider(empty)).toBe('gemini');
    expect(getProfileGeminiModel(empty)).toBe('gemini-3.8-flash');
    expect(isProfileTtsEnabled(empty)).toBe(true);
    expect(getProfileTtsVoice(empty)).toBe('Sulafat');
    expect(getGeminiVoiceKey(empty)).toBeNull();
    expect(hasGeminiVoiceKey(empty)).toBe(false);

    const hybrid = makeProfile({
      aiProvider: 'openrouter',
      openRouterApiKey: 'or-key',
      apiKey: 'gem-voice-key',
      geminiModel: ' gemini-3.5-flash-lite ',
      ttsEnabled: false,
      ttsVoice: 'Kore',
    });
    expect(getActiveApiKey(hybrid)).toBe('or-key');
    expect(getGeminiVoiceKey(hybrid)).toBe('gem-voice-key');
    expect(hasGeminiVoiceKey(hybrid)).toBe(true);
    expect(getProfileGeminiModel(hybrid)).toBe('gemini-3.5-flash-lite');
    expect(isProfileTtsEnabled(hybrid)).toBe(false);
    expect(getProfileTtsVoice(hybrid)).toBe('Kore');
  });
});
