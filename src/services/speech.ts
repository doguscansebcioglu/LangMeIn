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

export interface SpeechRecognitionHandle {
  stop: () => void;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionConstructor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function startSpeechRecognition(
  langCode: LanguageCode,
  handlers: {
    onResult: (transcript: string) => void;
    onError?: (message: string) => void;
    onEnd?: () => void;
  }
): SpeechRecognitionHandle {
  const Ctor = getSpeechRecognitionConstructor();
  if (!Ctor) {
    handlers.onError?.('Speech recognition is not supported in this browser.');
    handlers.onEnd?.();
    return { stop: () => {} };
  }

  const recognition = new Ctor();
  recognition.lang = getLanguageInfo(langCode).bcp47;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  recognition.onresult = (event) => {
    const firstResult = event.results?.[0]?.[0];
    const transcript = firstResult?.transcript?.trim() ?? '';
    if (transcript) {
      handlers.onResult(transcript);
    }
  };
  recognition.onerror = (event) => {
    handlers.onError?.(
      event.error ? `Mic recognition error: ${event.error}` : 'Could not recognize speech.'
    );
  };
  recognition.onend = () => {
    handlers.onEnd?.();
  };

  try {
    recognition.start();
  } catch (err) {
    handlers.onError?.(
      err instanceof Error ? err.message : 'Could not start speech recognition.'
    );
    handlers.onEnd?.();
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    },
  };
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
