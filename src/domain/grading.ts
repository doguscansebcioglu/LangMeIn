export interface NormalizeOptions {
  stripDiacritics?: boolean;
}

export interface GradeResult {
  correct: boolean;
  accentWarning: boolean;
  matchedAnswer?: string;
}

export function normalizeText(
  input: string,
  options: NormalizeOptions = {}
): string {
  let result = input
    .replace(/[\u3000\s]+/g, ' ')
    .trim()
    .replace(/[.!?。？！…]+$/u, '')
    .trim()
    .normalize('NFC')
    .toLowerCase()
    // Standard JS toLowerCase() converts Turkish 'İ' into 'i\u0307'; collapse it so 'İstanbul' matches 'istanbul'.
    .replace(/i\u0307/g, 'i');

  if (options.stripDiacritics) {
    result = result
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/ı/g, 'i')
      .replace(/ł/g, 'l')
      .normalize('NFC');
  }

  return result;
}

export function gradeTextAnswer(
  userInput: string,
  acceptedAnswers: readonly string[]
): GradeResult {
  const exactUser = normalizeText(userInput, { stripDiacritics: false });
  if (!exactUser) {
    return { correct: false, accentWarning: false };
  }

  for (const answer of acceptedAnswers) {
    const exactAccepted = normalizeText(answer, { stripDiacritics: false });
    if (exactAccepted && exactUser === exactAccepted) {
      return {
        correct: true,
        accentWarning: false,
        matchedAnswer: answer.trim(),
      };
    }
  }

  const foldedUser = normalizeText(userInput, { stripDiacritics: true });
  for (const answer of acceptedAnswers) {
    const foldedAccepted = normalizeText(answer, { stripDiacritics: true });
    if (foldedAccepted && foldedUser === foldedAccepted) {
      return {
        correct: true,
        accentWarning: true,
        matchedAnswer: answer.trim(),
      };
    }
  }

  return { correct: false, accentWarning: false };
}

export function gradeMultipleChoice(
  selectedIndex: number,
  correctIndex: number
): { correct: boolean; accentWarning: false } {
  return {
    correct: selectedIndex === correctIndex,
    accentWarning: false,
  };
}
