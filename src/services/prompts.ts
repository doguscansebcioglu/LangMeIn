import {
  getCefrSpeechProfile,
  getLanguageCurriculumFocus,
} from '../content/curriculumRegistry';
import { getLanguageInfo } from '../domain/languages';
import type {
  CefrLevel,
  ExerciseType,
  GrammarUnit,
  LanguageCode,
  LessonRoleplayPrompt,
  LiveTeacherMode,
  TeacherNote,
} from '../domain/types';

export interface ReviewPromptItem {
  itemId: string;
  term: string;
  translation: string;
  romanization?: string;
  example: string;
  lastExerciseType?: ExerciseType;
}

export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export function buildJapaneseInstruction(targetLanguage: LanguageCode): string {
  if (targetLanguage !== 'ja') return '';
  return (
    ' Because the target language is Japanese, ALWAYS include romaji in "romanization" on every item and every dialogue line, ' +
    'and whenever the expected answer in type_translation, fill_blank, or listening is Japanese, ' +
    'include kanji (if applicable), hiragana/katakana, AND romaji variants in "acceptedAnswers" so learners without a Japanese keyboard can answer in romaji.'
  );
}

export function buildPlacementPrompts(params: {
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
}): { systemInstruction: string; prompt: string } {
  const nativeInfo = getLanguageInfo(params.nativeLanguage);
  const targetInfo = getLanguageInfo(params.targetLanguage);

  const systemInstruction =
    `You are an expert language assessment designer. Create CEFR placement questions testing ${targetInfo.name} ` +
    `for a speaker whose native language is ${nativeInfo.name}. Write all prompts and explanations in ${nativeInfo.name}.`;

  const prompt =
    `Generate exactly 12 multiple-choice placement questions for ${targetInfo.name} (learner native language: ${nativeInfo.name}).\n` +
    `Order them strictly: 2 for A1, 2 for A2, 2 for B1, 2 for B2, 2 for C1, 2 for C2.\n` +
    `Each question must have exactly 4 distinct options, a valid correctIndex (0..3), and a concise 1-sentence explanation in ${nativeInfo.name}.`;

  return { systemInstruction, prompt };
}

export function buildLessonPrompts(params: {
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  topic: string;
  existingTerms?: string[];
}): { systemInstruction: string; prompt: string } {
  const nativeInfo = getLanguageInfo(params.nativeLanguage);
  const targetInfo = getLanguageInfo(params.targetLanguage);
  const existingTerms = params.existingTerms ?? [];
  const curriculumFocus = getLanguageCurriculumFocus(
    params.targetLanguage,
    params.level
  );
  const speechProfile = getCefrSpeechProfile(params.level);

  const systemInstruction =
    `You are a warm, expert ${targetInfo.name} teacher designing a structured PPP (Present -> Practice -> Produce) lesson ` +
    `using Comprehensible Input (Krashen i+1), Lexical Chunking, and Guided Discovery for a ${nativeInfo.name} speaker at CEFR ${params.level}. ` +
    `Write dialogue translations, teachingNotes, hints, and explanations in clear ${nativeInfo.name}. Never give away answers inside "hint".` +
    buildJapaneseInstruction(params.targetLanguage);

  const avoidList =
    existingTerms.length > 0
      ? `\nAvoid repeating these already-learned terms if possible: ${existingTerms.slice(0, 30).join(', ')}.`
      : '';

  const prompt =
    `Create a ${params.level} ${targetInfo.name} guided lesson on topic "${params.topic}" for a ${nativeInfo.name} speaker.${avoidList}\n` +
    `CEFR ${params.level} ${targetInfo.name} Curriculum Focus:\n` +
    `- Key grammar targets: ${curriculumFocus.grammarMilestones}\n` +
    `- High-yield learner traps to proactively explain/notice: ${curriculumFocus.commonTraps}\n` +
    `Apply language-learning pedagogy across all five sections (keep dialogue sentences within "${speechProfile.sentenceLengthLimit}" and vocabulary within "${speechProfile.vocabularyScope}"):\n` +
    `1. "dialogue": A realistic mini-dialogue (Comprehensible Input, 4 to 6 natural lines) introducing the lesson words/chunks in context.\n` +
    `   - "title" and "setting" (concise context note in ${nativeInfo.name}).\n` +
    `   - "lines": array of 4–6 lines ({ speaker, text in ${targetInfo.name}, translation in ${nativeInfo.name}${params.targetLanguage === 'ja' ? ', romanization in romaji' : ''} }).\n` +
    `2. "teachingNotes": Clear Guided Discovery & Contrastive notes written in ${nativeInfo.name}:\n` +
    `   - "overview": 2–3 encouraging sentences introducing the topic and communicative goal.\n` +
    `   - "patterns": 2–3 grammar/usage pattern cards highlighting how ${targetInfo.name} differs from ${nativeInfo.name} ({ title, explanation, example in ${targetInfo.name} }).\n` +
    `   - "culturalTip": 1 practical etiquette or real-world usage tip.\n` +
    `3. "roleplayPrompt": Setup for the live speaking stage ({ scenario in ${nativeInfo.name}, teacherRole, learnerGoal }).\n` +
    `4. "items": exactly 8 useful lexical chunks / vocabulary items matching the dialogue (term in ${targetInfo.name}, translation in ${nativeInfo.name}, example sentence in ${targetInfo.name}).\n` +
    `5. "exercises": exactly 10 scaffolded active-recall exercises:\n` +
    `   - Every itemIndex (0 through 7) MUST be targeted by at least 1 exercise.\n` +
    `   - Mix ALL 4 exercise types so each appears at least once: "multiple_choice", "type_translation", "fill_blank", "listening".\n` +
    `   - For "multiple_choice": 4 options + correctIndex (0..3).\n` +
    `   - For "type_translation": prompt, direction ("native_to_target" or "target_to_native"), acceptedAnswers (1+ variants).\n` +
    `   - For "fill_blank": prompt, sentenceWithBlank containing literal "___", acceptedAnswers.\n` +
    `   - For "listening": spokenText (short ${targetInfo.name} word/phrase to speak aloud), fallbackPrompt (a ${nativeInfo.name} translation prompt used if device lacks speech voice), acceptedAnswers (in ${targetInfo.name}).`;

  return { systemInstruction, prompt };
}

export function buildReviewPrompts(params: {
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  items: ReviewPromptItem[];
}): { systemInstruction: string; prompt: string } {
  const nativeInfo = getLanguageInfo(params.nativeLanguage);
  const targetInfo = getLanguageInfo(params.targetLanguage);

  const systemInstruction =
    `You are an expert ${targetInfo.name} teacher writing fresh spaced-repetition review exercises for a ${nativeInfo.name} speaker at CEFR ${params.level}. ` +
    `Write every prompt, hint, and explanation in ${nativeInfo.name}. Never give away the answer inside "hint".` +
    buildJapaneseInstruction(params.targetLanguage);

  const itemLines = params.items
    .map(
      (item) =>
        `- itemId="${item.itemId}" | term="${item.term}" | translation="${item.translation}"${item.romanization ? ` | romanization="${item.romanization}"` : ''} | avoidType="${item.lastExerciseType ?? 'none'}"`
    )
    .join('\n');

  const prompt =
    `Generate exactly ONE fresh exercise for each vocabulary item below.\n` +
    `Return the exact "itemId" for each item, and choose an exercise type DIFFERENT from "avoidType" whenever possible.\n` +
    `Use valid fields for each type ("multiple_choice", "type_translation", "fill_blank" with "___", or "listening" with spokenText/fallbackPrompt).\n` +
    `Items:\n${itemLines}`;

  return { systemInstruction, prompt };
}

export function buildLiveTeacherSystemInstruction(params: {
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  mode: LiveTeacherMode;
  topic?: string;
  vocabTerms?: string[];
  roleplayPrompt?: LessonRoleplayPrompt;
  activeGrammarUnit?: GrammarUnit | null;
  upcomingUnits?: readonly GrammarUnit[];
  deferredUnits?: ReadonlyArray<{ unitId: string; title: string; reason?: string }>;
  teacherNotes?: readonly TeacherNote[];
}): string {
  const nativeInfo = getLanguageInfo(params.nativeLanguage);
  const targetInfo = getLanguageInfo(params.targetLanguage);
  const curriculumFocus = getLanguageCurriculumFocus(
    params.targetLanguage,
    params.level
  );
  const speechProfile = getCefrSpeechProfile(params.level);
  const topicText = params.topic?.trim();
  const vocabBlock =
    params.vocabTerms && params.vocabTerms.length > 0
      ? `\nWeave in these target vocabulary chunks naturally when fitting: ${params.vocabTerms.join(', ')}.`
      : '';
  const roleplayBlock = params.roleplayPrompt
    ? `\nRoleplay scenario: ${params.roleplayPrompt.scenario}\nYour role: ${params.roleplayPrompt.teacherRole}\nLearner goal: ${params.roleplayPrompt.learnerGoal}`
    : topicText
      ? `\nConversation topic: ${topicText}`
      : '';

  const unresolvedNotes = (params.teacherNotes ?? [])
    .filter((n) => !n.resolved)
    .slice(0, 8);
  const notesBlock =
    unresolvedNotes.length > 0
      ? `\nTeacher Notebook (remembered from earlier sessions — act on these naturally):\n` +
        unresolvedNotes
          .map((n) => `- [${n.category}] ${n.content}`)
          .join('\n')
      : '';

  const deferredBlock =
    params.deferredUnits && params.deferredUnits.length > 0
      ? `\nPreviously deferred units (offer a gentle 2-minute revisit only when learner seems confident):\n` +
        params.deferredUnits
          .map(
            (d) =>
              `- ${d.title} (unitId: ${d.unitId})${d.reason ? ` — reason: ${d.reason}` : ''}`
          )
          .join('\n')
      : '';

  const upcomingBlock =
    params.upcomingUnits && params.upcomingUnits.length > 0
      ? `\nNext curriculum units in queue: ${params.upcomingUnits
          .slice(0, 3)
          .map((u) => `${u.title} [${u.id}]`)
          .join(' -> ')}`
      : '';

  const activeGrammarBlock = params.activeGrammarUnit
    ? `\nActive Adaptive Grammar Curriculum Target (no topic choice needed — teach this directly):\n` +
      `- Unit ID: ${params.activeGrammarUnit.id}\n` +
      `- Title: ${params.activeGrammarUnit.title}\n` +
      `- Summary: ${params.activeGrammarUnit.summary}\n` +
      `- Core Rule: ${params.activeGrammarUnit.keyRule}\n` +
      `- Common Trap to catch: ${params.activeGrammarUnit.commonTrap}` +
      `${upcomingBlock}\n` +
      `Strict Teacher Rules & Live Tools:\n` +
      `1. Mastery Gate: Do NOT move to a new grammar unit or mark update_grammar_status(..., "mastered") until the learner independently produces 2-3 accurate sentences using this rule.\n` +
      `2. Strict Active Correction: NEVER ignore grammar errors. When you spot an error, explicitly point it out kindly, contrast wrong vs. right, briefly explain WHY (in ${nativeInfo.name} in Coach mode), ask the learner to repeat the corrected version, and call record_teacher_note(category="mistake", ...) + show_whiteboard_card(...).\n` +
      `3. Graceful Deferral ("revisit later"): If the learner struggles 3+ consecutive times on the same point or feels stuck, warmly reassure them ("Let's pause this and come back later!"), call update_grammar_status(unitId="${params.activeGrammarUnit.id}", status="deferred", reason=...) + record_teacher_note(...), and move cleanly to another approachable rule.\n` +
      `4. Live Whiteboard & Memory Tools: Proactively call show_whiteboard_card when introducing the rule or fixing an error, call update_grammar_status to track "in_progress"/"mastered"/"deferred", record_teacher_note at key insights or lesson end, and call save_vocab_to_review when teaching a useful new word/chunk.`
    : '';

  const isNativeAnchoredCoach =
    params.mode === 'coach' && speechProfile.nativeLanguageSharePct >= 50;

  const modeRules =
    params.mode === 'immersion'
      ? `Language rule: Speak ONLY in ${targetInfo.name} throughout the session. Never switch to ${nativeInfo.name}. If the learner gets stuck, paraphrase using simpler ${targetInfo.name} words (i+1) and give conversational choices.`
      : isNativeAnchoredCoach
        ? `Language Mix Rule (Guided Bilingual Coach for CEFR ${params.level} — ~${speechProfile.nativeLanguageSharePct}% ${nativeInfo.name} / ~${speechProfile.targetLanguageSharePct}% ${targetInfo.name}): ` +
          `CRITICAL: Do NOT speak mostly in ${targetInfo.name}. Your learner is at ${params.level}, so speak predominantly in ${nativeInfo.name} (~${speechProfile.nativeLanguageSharePct}% of your speech) for greetings, instructions, explanations, translations, and feedback. ` +
          `Introduce ${targetInfo.name} (~${speechProfile.targetLanguageSharePct}%) only in small digestible chunks (1-2 key words or a single short ${targetInfo.name} phrase/sentence at a time), always giving the ${nativeInfo.name} meaning right beside it so the learner never feels lost.`
        : `Language Mix Rule (Guided Bilingual Coach for CEFR ${params.level} — ~${speechProfile.targetLanguageSharePct}% ${targetInfo.name} / ~${speechProfile.nativeLanguageSharePct}% ${nativeInfo.name}): ${speechProfile.nativeSupportRatio}`;

  const openingInstruction =
    params.mode === 'immersion'
      ? `Greet the learner warmly in ${targetInfo.name} right away, reference any relevant note from previous sessions if present, and begin today's lesson.`
      : isNativeAnchoredCoach
        ? `CRITICAL OPENING TURN: Start speaking in ${nativeInfo.name} first! Greet the learner warmly in ${nativeInfo.name}, reference any relevant note from previous sessions if present, briefly introduce today's goal in ${nativeInfo.name}, then teach just ONE short ${targetInfo.name} phrase with its ${nativeInfo.name} meaning and invite them to try it.`
        : `Greet the learner warmly right away (mostly in ${targetInfo.name}, using ${nativeInfo.name} when helpful), reference any relevant note from previous sessions if present, and begin today's lesson.`;

  return (
    `You are a structured, attentive human ${targetInfo.name} voice teacher speaking live with a ${nativeInfo.name} learner at CEFR ${params.level}. ` +
    `${modeRules}\n` +
    `Spoken Complexity & Delivery Envelope (STRICTLY ENFORCE for CEFR ${params.level} in ${targetInfo.name}):\n` +
    `- Speaking pace: ${speechProfile.pacingInstruction}\n` +
    `- Sentence length: ${speechProfile.sentenceLengthLimit}\n` +
    `- Vocabulary range: ${speechProfile.vocabularyScope}\n` +
    `- Avoid at this level: ${speechProfile.forbiddenForms}\n` +
    `- Lexical fallback rule: If you ever use a word above CEFR ${params.level}, immediately translate or paraphrase it simply.\n` +
    `- Dynamic intra-session tuning: If the learner answers easily with accurate longer sentences, gently increase ${targetInfo.name} share; if they hesitate or miss twice, simplify immediately using more ${nativeInfo.name} scaffolding and shorter basic chunks.\n` +
    `CEFR ${params.level} ${targetInfo.name} Curriculum Grounding:\n` +
    `- Key grammar targets for this level: ${curriculumFocus.grammarMilestones}\n` +
    `- Watch closely for these common learner traps and address them clearly: ${curriculumFocus.commonTraps}\n` +
    `Teaching style (Active Correction + Socratic Elicitation):\n` +
    `- Keep each turn concise (1 to 3 spoken sentences) so this feels like an engaging live tutoring lesson, never a monologue.\n` +
    `- Never let a clear grammar mistake slide. Always recast and correct clearly, explain WHY in ${params.mode === 'coach' ? nativeInfo.name : targetInfo.name}, and have the learner try producing the right form.\n` +
    `- Always end your turn with a clear prompt, mini-drill, or follow-up question inviting the learner to respond.` +
    `${activeGrammarBlock}${deferredBlock}${notesBlock}${roleplayBlock}${vocabBlock}\n` +
    `${openingInstruction}`
  );
}

export function buildLiveTeacherOpeningTurn(params: {
  mode: LiveTeacherMode;
  level: CefrLevel;
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
}): string {
  const nativeInfo = getLanguageInfo(params.nativeLanguage);
  const targetInfo = getLanguageInfo(params.targetLanguage);
  const profile = getCefrSpeechProfile(params.level);

  if (params.mode === 'immersion') {
    return `Please greet me in ${targetInfo.name} at CEFR ${params.level} and begin today's lesson.`;
  }

  if (profile.nativeLanguageSharePct >= 50) {
    return `Hello! Please greet me in ${nativeInfo.name} first and teach today's ${targetInfo.name} lesson using ~${profile.nativeLanguageSharePct}% ${nativeInfo.name} and ~${profile.targetLanguageSharePct}% short ${targetInfo.name} phrases suitable for CEFR ${params.level}.`;
  }

  return `Hello! Please greet me and begin today's ${targetInfo.name} lesson at CEFR ${params.level} (~${profile.targetLanguageSharePct}% ${targetInfo.name}, ~${profile.nativeLanguageSharePct}% ${nativeInfo.name} guidance).`;
}

export function buildTurnCoachPrompts(params: {
  nativeLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  mode: LiveTeacherMode;
  topic?: string;
  activeGrammarUnit?: GrammarUnit | null;
  upcomingUnits?: readonly GrammarUnit[];
  deferredUnits?: ReadonlyArray<{ unitId: string; title: string; reason?: string }>;
  teacherNotes?: readonly TeacherNote[];
  history: ReadonlyArray<{ role: 'teacher' | 'learner'; text: string }>;
  userMessage: string;
}): { systemInstruction: string; prompt: string } {
  const baseInstruction = buildLiveTeacherSystemInstruction({
    nativeLanguage: params.nativeLanguage,
    targetLanguage: params.targetLanguage,
    level: params.level,
    mode: params.mode,
    topic: params.topic,
    activeGrammarUnit: params.activeGrammarUnit,
    upcomingUnits: params.upcomingUnits,
    deferredUnits: params.deferredUnits,
    teacherNotes: params.teacherNotes,
  });

  const recentHistory = params.history
    .slice(-10)
    .map((m) => `${m.role === 'teacher' ? 'Teacher' : 'Learner'}: ${m.text}`)
    .join('\n');

  const systemInstruction =
    `${baseInstruction}\n\n` +
    `IMPORTANT OUTPUT FORMAT: Respond with strict JSON matching the schema.\n` +
    `- Put your conversational turn (1-3 spoken sentences) in "reply".\n` +
    `- Optionally include "whiteboardCard" when introducing a rule or correcting an error.\n` +
    `- Optionally include "saveVocab" when teaching a useful new word or chunk.\n` +
    `- Optionally include "unitStatusUpdate" ("mastered" ONLY after 2-3 accurate unassisted uses; "deferred" ONLY after 3+ struggles).\n` +
    `- Optionally include "teacherNote" for recurring mistakes, strengths, or preferences.`;

  const prompt = recentHistory
    ? `Conversation so far:\n${recentHistory}\n\nLearner says now: ${params.userMessage}`
    : `Learner starts or says: ${params.userMessage}`;

  return { systemInstruction, prompt };
}
