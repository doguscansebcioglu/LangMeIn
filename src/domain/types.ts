export type LanguageCode = 'en' | 'tr' | 'de' | 'es' | 'fr' | 'it' | 'ja';

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type ExerciseType =
  | 'multiple_choice'
  | 'type_translation'
  | 'fill_blank'
  | 'listening';

export interface MultipleChoicePayload {
  type: 'multiple_choice';
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  hint: string;
  explanation: string;
}

export interface TypeTranslationPayload {
  type: 'type_translation';
  prompt: string;
  direction: 'native_to_target' | 'target_to_native';
  acceptedAnswers: string[];
  hint: string;
  explanation: string;
}

export interface FillBlankPayload {
  type: 'fill_blank';
  prompt: string;
  sentenceWithBlank: string;
  acceptedAnswers: string[];
  hint: string;
  explanation: string;
}

export interface ListeningPayload {
  type: 'listening';
  spokenText: string;
  fallbackPrompt: string;
  acceptedAnswers: string[];
  hint: string;
  explanation: string;
}

export type ExercisePayload =
  | MultipleChoicePayload
  | TypeTranslationPayload
  | FillBlankPayload
  | ListeningPayload;

export type AiProvider = 'gemini' | 'openrouter';

export interface Profile {
  id: string;
  name: string;
  nativeLanguage: LanguageCode;
  apiKey: string | null;
  aiProvider?: AiProvider;
  openRouterApiKey?: string | null;
  openRouterModel?: string;
  geminiModel?: string;
  ttsEnabled?: boolean;
  ttsVoice?: string;
  createdAt: number;
}

export interface Course {
  id: string;
  profileId: string;
  targetLanguage: LanguageCode;
  level: CefrLevel;
  placementDone: boolean;
  createdAt: number;
}

export type LessonStage =
  | 'immerse'
  | 'explain'
  | 'practice'
  | 'speak'
  | 'completed';

export type LiveTeacherMode = 'coach' | 'immersion';

export interface DialogueLine {
  speaker: string;
  text: string;
  translation: string;
  romanization?: string;
}

export interface LessonDialogue {
  title: string;
  setting: string;
  lines: DialogueLine[];
}

export interface LessonGrammarPattern {
  title: string;
  explanation: string;
  example: string;
}

export interface LessonTeachingNotes {
  overview: string;
  patterns: LessonGrammarPattern[];
  culturalTip: string;
}

export interface LessonRoleplayPrompt {
  scenario: string;
  teacherRole: string;
  learnerGoal: string;
}

export interface CachedAudioClip {
  key: string;
  mimeType: string;
  base64Data: string;
  createdAt: number;
}

export interface Lesson {
  id: string;
  courseId: string;
  topic: string;
  level: CefrLevel;
  status: 'in_progress' | 'completed';
  stage?: LessonStage;
  dialogue?: LessonDialogue;
  teachingNotes?: LessonTeachingNotes;
  roleplayPrompt?: LessonRoleplayPrompt;
  createdAt: number;
}

export interface VocabItem {
  id: string;
  courseId: string;
  lessonId: string;
  term: string;
  translation: string;
  romanization?: string;
  example: string;
  mastery: number;
  dueAt: number | null;
  lastExerciseType?: ExerciseType;
}

export interface Exercise {
  id: string;
  lessonId: string | null;
  itemId: string;
  type: ExerciseType;
  payload: ExercisePayload;
  orderIndex?: number;
  createdAt: number;
}

export interface Attempt {
  id: string;
  exerciseId: string;
  itemId: string;
  correct: boolean;
  hintUsed?: boolean;
  answeredAt: number;
}

export interface PlacementQuestion {
  level: CefrLevel;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface GeneratedVocabItem {
  term: string;
  translation: string;
  romanization?: string;
  example: string;
}

export interface GeneratedExercise {
  itemIndex: number;
  type: ExerciseType;
  payload: ExercisePayload;
}

export type GrammarUnitStatus =
  | 'not_started'
  | 'in_progress'
  | 'mastered'
  | 'deferred';

export type TeacherNoteCategory =
  | 'mistake'
  | 'strength'
  | 'preference'
  | 'session_summary';

export interface GrammarUnit {
  id: string;
  language: LanguageCode;
  level: CefrLevel;
  order: number;
  title: string;
  summary: string;
  keyRule: string;
  commonTrap: string;
}

export interface GrammarProgress {
  id: string;
  courseId: string;
  unitId: string;
  level: CefrLevel;
  status: GrammarUnitStatus;
  reason?: string;
  updatedAt: number;
}

export interface TeacherNote {
  id: string;
  courseId: string;
  category: TeacherNoteCategory;
  content: string;
  unitId?: string;
  resolved?: boolean;
  createdAt: number;
}

export interface WhiteboardCard {
  id: string;
  title: string;
  explanation: string;
  correctExample: string;
  incorrectExample?: string;
  createdAt: number;
}

export interface GeneratedLesson {
  dialogue?: LessonDialogue;
  teachingNotes?: LessonTeachingNotes;
  roleplayPrompt?: LessonRoleplayPrompt;
  items: GeneratedVocabItem[];
  exercises: GeneratedExercise[];
}
