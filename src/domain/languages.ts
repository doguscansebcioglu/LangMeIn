import type { CefrLevel, LanguageCode } from './types';

export interface LanguageInfo {
  code: LanguageCode;
  name: string;
  nativeName: string;
  bcp47: string;
  shortCode: string;
}

export const LANGUAGES: readonly LanguageInfo[] = [
  { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-US', shortCode: 'EN' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', bcp47: 'tr-TR', shortCode: 'TR' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', bcp47: 'de-DE', shortCode: 'DE' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', bcp47: 'es-ES', shortCode: 'ES' },
  { code: 'fr', name: 'French', nativeName: 'Français', bcp47: 'fr-FR', shortCode: 'FR' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', bcp47: 'it-IT', shortCode: 'IT' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', bcp47: 'ja-JP', shortCode: 'JA' },
] as const;

export const CEFR_LEVELS: readonly CefrLevel[] = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
] as const;

export const SUGGESTED_TOPICS: Record<CefrLevel, readonly string[]> = {
  A1: [
    'Greetings & Introductions',
    'Food & Drink',
    'Family & Friends',
    'Numbers & Time',
    'Around the Home',
    'Shopping & Prices',
  ],
  A2: [
    'Daily Routines',
    'Travel & Directions',
    'Weather & Seasons',
    'Ordering at a Restaurant',
    'Hobbies & Free Time',
    'Health & Doctor Visits',
  ],
  B1: [
    'Work & Career',
    'Movies, Books & Music',
    'Technology & Social Media',
    'Past Experiences & Stories',
    'Making Plans & Opinions',
    'City Life vs. Nature',
  ],
  B2: [
    'Current Events & News',
    'Debating Pros & Cons',
    'Education & Learning',
    'Environment & Sustainability',
    'Workplace Negotiation',
    'Culture & Traditions',
  ],
  C1: [
    'Economics & Innovation',
    'Psychology & Behavior',
    'Idioms & Nuanced Expressions',
    'Academic & Persuasive Writing',
    'Ethics & Modern Society',
    'Literature & Critique',
  ],
  C2: [
    'Rhetoric & Humor',
    'Philosophy & Abstract Ideas',
    'Policy, Law & Governance',
    'Subtle Register & Tone',
    'Journalism & Satire',
    'Specialized Technical Discourse',
  ],
};

export function getLanguageInfo(code: LanguageCode): LanguageInfo {
  const found = LANGUAGES.find((lang) => lang.code === code);
  if (!found) {
    throw new Error(`Unsupported language code: ${code}`);
  }
  return found;
}

export function getAvailableTargetLanguages(
  nativeLanguage: LanguageCode,
  existingTargets: LanguageCode[] = []
): LanguageInfo[] {
  const excluded = new Set<LanguageCode>([nativeLanguage, ...existingTargets]);
  return LANGUAGES.filter((lang) => !excluded.has(lang.code));
}
