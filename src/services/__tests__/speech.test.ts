import { describe, expect, it } from 'vitest';
import { hasVoiceForLanguage, resolveExerciseForDisplay } from '../speech';
import type { Exercise } from '../../domain/types';

describe('hasVoiceForLanguage', () => {
  const voices = [
    { lang: 'en-US', name: 'English US' },
    { lang: 'es-ES', name: 'Spanish' },
    { lang: 'ja_JP', name: 'Japanese' },
  ] as unknown as SpeechSynthesisVoice[];

  it('matches language code prefix case-insensitively', () => {
    expect(hasVoiceForLanguage('en', voices)).toBe(true);
    expect(hasVoiceForLanguage('es', voices)).toBe(true);
    expect(hasVoiceForLanguage('ja', voices)).toBe(true);
    expect(hasVoiceForLanguage('tr', voices)).toBe(false);
  });
});

describe('resolveExerciseForDisplay', () => {
  const listeningExercise: Exercise = {
    id: 'ex-listen',
    lessonId: 'l1',
    itemId: 'i1',
    type: 'listening',
    payload: {
      type: 'listening',
      spokenText: 'Gute Nacht',
      fallbackPrompt: 'Translate "Good night" into German',
      acceptedAnswers: ['gute nacht'],
      hint: 'Starts with G',
      explanation: 'Gute Nacht means good night.',
    },
    createdAt: 1000,
  };

  it('keeps listening exercise intact when a voice is available', () => {
    const resolved = resolveExerciseForDisplay(listeningExercise, true);
    expect(resolved.convertedFromListening).toBe(false);
    expect(resolved.exercise.type).toBe('listening');
    expect(resolved.exercise.payload.type).toBe('listening');
  });

  it('converts listening exercise to type_translation using fallbackPrompt when no voice is available', () => {
    const resolved = resolveExerciseForDisplay(listeningExercise, false);
    expect(resolved.convertedFromListening).toBe(true);
    expect(resolved.exercise.type).toBe('type_translation');
    expect(resolved.exercise.payload).toEqual({
      type: 'type_translation',
      prompt: 'Translate "Good night" into German',
      direction: 'native_to_target',
      acceptedAnswers: ['gute nacht'],
      hint: 'Starts with G',
      explanation: 'Gute Nacht means good night.',
    });
  });
});
