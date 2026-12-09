import type { AiProvider, Profile } from './types';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const GEMINI_LIVE_MODEL = 'gemini-3.8-live';
export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const DEFAULT_TTS_VOICE = 'Sulafat';
export const DEFAULT_OPENROUTER_MODEL = 'openrouter/auto';

export interface PresetModelOption {
  id: string;
  label: string;
}

export const GEMINI_PRESET_MODELS: readonly PresetModelOption[] = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Balanced, Free Tier)' },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Fastest, Free Tier)',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite (Lightweight, Free Tier)',
  },
] as const;

export const TTS_VOICE_PRESETS: readonly PresetModelOption[] = [
  { id: 'Sulafat', label: 'Sulafat (Warm)' },
  { id: 'Kore', label: 'Kore (Clear)' },
  { id: 'Puck', label: 'Puck (Upbeat)' },
  { id: 'Achernar', label: 'Achernar (Soft)' },
] as const;

export const OPENROUTER_PRESET_MODELS: readonly PresetModelOption[] = [
  { id: 'openrouter/auto', label: 'Auto (Recommended)' },
  { id: 'openrouter/free', label: 'Free Router (free-tier models)' },
  { id: 'openai/gpt-4o-mini', label: 'OpenAI GPT-4o Mini' },
  { id: 'anthropic/claude-3.5-haiku', label: 'Anthropic Claude 3.5 Haiku' },
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    label: 'Llama 3.3 70B (Free)',
  },
] as const;

export function getProfileAiProvider(
  profile: Profile | null | undefined
): AiProvider {
  return profile?.aiProvider === 'openrouter' ? 'openrouter' : 'gemini';
}

export function getProfileGeminiModel(
  profile: Profile | null | undefined
): string {
  const custom = profile?.geminiModel?.trim();
  return custom || DEFAULT_GEMINI_MODEL;
}

export function getProfileOpenRouterModel(
  profile: Profile | null | undefined
): string {
  const custom = profile?.openRouterModel?.trim();
  return custom || DEFAULT_OPENROUTER_MODEL;
}

export function isProfileTtsEnabled(
  profile: Profile | null | undefined
): boolean {
  return profile?.ttsEnabled !== false;
}

export function getProfileTtsVoice(
  profile: Profile | null | undefined
): string {
  const voice = profile?.ttsVoice?.trim();
  return voice || DEFAULT_TTS_VOICE;
}

export function getGeminiVoiceKey(
  profile: Profile | null | undefined
): string | null {
  return profile?.apiKey?.trim() || null;
}

export function hasGeminiVoiceKey(
  profile: Profile | null | undefined
): boolean {
  return Boolean(getGeminiVoiceKey(profile));
}

export function getActiveApiKey(
  profile: Profile | null | undefined
): string | null {
  if (!profile) return null;
  const provider = getProfileAiProvider(profile);
  if (provider === 'openrouter') {
    return profile.openRouterApiKey?.trim() || null;
  }
  return profile.apiKey?.trim() || null;
}

export function hasActiveApiKey(profile: Profile | null | undefined): boolean {
  return Boolean(getActiveApiKey(profile));
}

export function getProviderDisplayName(provider: AiProvider): string {
  return provider === 'openrouter' ? 'OpenRouter' : 'Google Gemini';
}
