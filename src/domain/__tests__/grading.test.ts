import { describe, expect, it } from 'vitest';
import {
  gradeMultipleChoice,
  gradeTextAnswer,
  normalizeText,
} from '../grading';

describe('normalizeText', () => {
  it('trims, collapses whitespace including full-width spaces, lowercases, and strips trailing punctuation', () => {
    expect(normalizeText('  Hello   World!  ')).toBe('hello world');
    expect(normalizeText('元気　ですか？')).toBe('元気 ですか');
    expect(normalizeText('Wait...')).toBe('wait');
    expect(normalizeText('Really?!')).toBe('really');
  });

  it('normalizes Turkish capital dotted I without leaving combining dot artifacts', () => {
    expect(normalizeText('İstanbul')).toBe('istanbul');
    expect(normalizeText('İyi akşamlar.')).toBe('iyi akşamlar');
  });
});

describe('gradeTextAnswer', () => {
  it('rejects empty or whitespace/punctuation-only answers', () => {
    expect(gradeTextAnswer('', ['hello'])).toEqual({
      correct: false,
      accentWarning: false,
    });
    expect(gradeTextAnswer('   ...  ', ['hello'])).toEqual({
      correct: false,
      accentWarning: false,
    });
  });

  it('accepts exact normalized matches with no accent warning', () => {
    const result = gradeTextAnswer('  Café! ', ['café', 'coffee']);
    expect(result).toEqual({
      correct: true,
      accentWarning: false,
      matchedAnswer: 'café',
    });
  });

  it('accepts Turkish İstanbul against istanbul without false accent warning', () => {
    const result = gradeTextAnswer('İstanbul', ['istanbul']);
    expect(result).toEqual({
      correct: true,
      accentWarning: false,
      matchedAnswer: 'istanbul',
    });
  });

  it('accepts missing accents/diacritics with accentWarning true', () => {
    expect(gradeTextAnswer('cafe', ['café'])).toEqual({
      correct: true,
      accentWarning: true,
      matchedAnswer: 'café',
    });
    expect(gradeTextAnswer('uber', ['über'])).toEqual({
      correct: true,
      accentWarning: true,
      matchedAnswer: 'über',
    });
    expect(gradeTextAnswer('gunaydin', ['günaydın'])).toEqual({
      correct: true,
      accentWarning: true,
      matchedAnswer: 'günaydın',
    });
    expect(gradeTextAnswer('isik', ['ışık'])).toEqual({
      correct: true,
      accentWarning: true,
      matchedAnswer: 'ışık',
    });
    expect(gradeTextAnswer('Işık', ['ışık'])).toEqual({
      correct: true,
      accentWarning: true,
      matchedAnswer: 'ışık',
    });
  });

  it('accepts Japanese kanji, kana, and romaji variants', () => {
    const accepted = ['ありがとうございます', '有難うございます', 'arigatou gozaimasu'];
    expect(gradeTextAnswer('ありがとうございます。', accepted)).toEqual({
      correct: true,
      accentWarning: false,
      matchedAnswer: 'ありがとうございます',
    });
    expect(gradeTextAnswer('Arigatou   gozaimasu!', accepted)).toEqual({
      correct: true,
      accentWarning: false,
      matchedAnswer: 'arigatou gozaimasu',
    });
  });

  it('marks genuinely wrong answers as incorrect', () => {
    expect(gradeTextAnswer('bonjour', ['merci'])).toEqual({
      correct: false,
      accentWarning: false,
    });
  });
});

describe('gradeMultipleChoice', () => {
  it('checks exact option index match with no accent warning', () => {
    expect(gradeMultipleChoice(2, 2)).toEqual({
      correct: true,
      accentWarning: false,
    });
    expect(gradeMultipleChoice(1, 2)).toEqual({
      correct: false,
      accentWarning: false,
    });
  });
});
