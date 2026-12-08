import { getLanguageInfo } from '../domain/languages';
import type { Exercise, LanguageCode } from '../domain/types';

function getCurrentVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

export function hasVoiceForLanguage(
  langCode: LanguageCode,
  voices: readonly SpeechSynthesisVoice[] = getCurrentVoices()
): boolean {
  const prefix = langCode.toLowerCase();
  return voices.some((voice) => {
    const normalized = voice.lang.toLowerCase().replace('_', '-');
    return normalized === prefix || normalized.startsWith(`${prefix}-`);
  });
}

export async function waitForVoices(
  timeoutMs = 1200
): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }

  const initial = getCurrentVoices();
  if (initial.length > 0) {
    return initial;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.(
        'voiceschanged',
        handleVoicesChanged
      );
      clearTimeout(timer);
      resolve(getCurrentVoices());
    };

    const handleVoicesChanged = () => {
      if (getCurrentVoices().length > 0) {
        finish();
      }
    };

    const timer = setTimeout(finish, timeoutMs);
    window.speechSynthesis.addEventListener?.(
      'voiceschanged',
      handleVoicesChanged
    );
  });
}

export function speakText(
  text: string,
  langCode: LanguageCode,
  rate = 1
): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return false;
  }

  const voices = getCurrentVoices();
  const prefix = langCode.toLowerCase();
  const matchingVoice = voices.find((voice) => {
    const normalized = voice.lang.toLowerCase().replace('_', '-');
    return normalized === prefix || normalized.startsWith(`${prefix}-`);
  });

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = getLanguageInfo(langCode).bcp47;
  utterance.rate = rate;
  if (matchingVoice) {
    utterance.voice = matchingVoice;
  }

  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}

export function resolveExerciseForDisplay(
  exercise: Exercise,
  voiceAvailable: boolean
): { exercise: Exercise; convertedFromListening: boolean } {
  if (exercise.payload.type === 'listening' && !voiceAvailable) {
    return {
      convertedFromListening: true,
      exercise: {
        ...exercise,
        type: 'type_translation',
        payload: {
          type: 'type_translation',
          prompt: exercise.payload.fallbackPrompt,
          direction: 'native_to_target',
          acceptedAnswers: exercise.payload.acceptedAnswers,
          hint: exercise.payload.hint,
          explanation: exercise.payload.explanation,
        },
      },
    };
  }

  return {
    exercise,
    convertedFromListening: false,
  };
}
