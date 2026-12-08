import type { AiProvider, Profile } from './types';

export const DEFAULT_OPENROUTER_MODEL = 'openrouter/auto';

export interface OpenRouterPresetModel {
  id: string;
  label: string;
}

export const OPENROUTER_PRESET_MODELS: readonly OpenRouterPresetModel[] = [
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

export function getProfileOpenRouterModel(
  profile: Profile | null | undefined
): string {
  const custom = profile?.openRouterModel?.trim();
  return custom || DEFAULT_OPENROUTER_MODEL;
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
