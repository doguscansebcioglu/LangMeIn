# LangMeIn v2 — Guided Learning Platform & Live AI Voice Teacher

Status: draft, awaiting approval
Date: 2026-12-09
Builds on: [LangMeIn v1 Design](./2026-12-09-langmein-v1-design.md)

## Intent

Transform LangMeIn from a drill/quiz app into a **real language-learning platform** powered by proven second-language teaching methodologies, Gemini free-tier models, natural Gemini audio, and a **Live AI Vocal Teacher** (`gemini-3.8-live`) that speaks with the learner in the target language and explains in their native language like a human tutor.

## Goals

1. **Teach before testing (4-Stage Lesson Loop):** Replace cold 10-exercise drills with a pedagogically grounded flow: **Immerse → Explain & Notice → Scaffolded Practice → Speak with AI Teacher**.
2. **Real-Time Live AI Voice Teacher:** Bidirectional voice conversation (`gemini-3.8-live` over WebSockets) with two selectable modes (**Guided Bilingual Coach** and **Full Immersion Roleplay**), live transcripts, gentle recasting, and hybrid text+voice fallback when a mic isn't available.
3. **Natural Gemini Audio with Offline Caching:** Use `gemini-3.8-flash-lite-tts` for lesson dialogues, vocabulary pronunciation, and listening exercises when online with a Gemini key, caching WAV audio locally in IndexedDB with `window.speechSynthesis` fallback offline.
4. **Gemini Free-Tier Model Choice:** Let learners choose among Gemini's free-tier models (`gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, or custom model ID) for lesson generation while retaining OpenRouter compatibility.
5. **Backward Compatibility:** All existing v1 profiles, courses, vocabulary items, and spaced-repetition reviews continue to work seamlessly (and v1 backups remain importable).

## Non-goals (v2)

- Backend relay server or ephemeral token minting service (remains 100% client-only BYOK).
- Pronunciation phoneme-level scoring algorithms outside the Live Teacher's conversational feedback.
- Multi-user classrooms or cloud sync.

## Teaching Methodologies Applied

Every generated lesson and Live Teacher prompt applies five established language-teaching practices:

1. **Comprehensible Input (Krashen `i+1`):** Stage 1 introduces all 8 target words/chunks inside a realistic 4–6 line mini-dialogue tuned slightly above the learner's CEFR level before any testing happens.
2. **Guided Discovery & Contrastive Explanation:** Stage 2 highlights 2–3 grammar/usage patterns and native-language transfer traps ("why it works this way, not word-for-word from your native language") in the learner's native language.
3. **Lexical Approach (Chunking):** Vocabulary includes natural multi-word phrases and usage context, not isolated dictionary words.
4. **PPP (Present → Practice → Produce):** Stage 1–2 (*Present*), Stage 3 (*Controlled Scaffolded Practice*), Stage 4 (*Free Production* in live conversation).
5. **Recasting & Socratic Elicitation (Live Teacher):** Instead of stopping conversation with harsh "Wrong!" alerts, the Live AI Teacher naturally echoes the corrected phrasing in context, explains briefly in the native language if needed (in Coach mode), and asks open follow-up questions.

## Decisions made by the product owner

1. **4-Stage Guided Lesson:** Immerse (mini-dialogue + audio) → Explain & Notice (patterns & vocab cards in native language) → Scaffolded Practice (active recall drills) → Speak with AI Teacher (lesson roleplay).
2. **Live AI Teacher Language Modes:** Learner picks per session: **Guided Bilingual Coach** (speaks target language, explains grammar/meaning in native language) OR **Full Immersion Roleplay** (100% target language).
3. **Lesson Audio:** `gemini-3.8-flash-lite-tts` when online with a Gemini key, with IndexedDB audio caching and browser `speechSynthesis` fallback offline.
4. **Gemini Free-Tier Models:** Model selector in Settings (`gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, plus custom model ID) for text/lesson generation, paired with `gemini-3.8-live` for the Live AI Teacher.

## Calls made by the designer (correct any of these)

- **Gemini Free-Tier Model Defaults:** Default lesson model remains `gemini-3.8-flash`; `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` are one-click presets in Settings for higher speed/free-tier quota.
- **Hybrid Provider + Gemini Voice (designer's call):** Lesson/placement/review text generation uses whichever provider is selected (`Google Gemini` or `OpenRouter`). Voice & audio features (`gemini-3.8-live` Live Voice Teacher and `gemini-3.8-flash-lite-tts` HD audio) always use the profile's stored Gemini key (`profile.apiKey`) if present, even when OpenRouter is selected for text lessons. In Settings, when OpenRouter is selected, a compact **Voice & Audio Gemini Key** input remains available so learners can optionally use OpenRouter for text and a free Gemini key for live voice. Without a Gemini key, Stage 1–3 audio uses browser `speechSynthesis` and Stage 4 / Live Teacher shows a direct link to Settings.
- **Audio Caching Scope:** Synthesized `audio/wav` clips from `gemini-3.8-flash-lite-tts` are cached in IndexedDB (`audioCache`, keyed by `lang:voice:text`) and capped at the most recent 200 clips (FIFO eviction) so storage stays bounded on mobile browsers.
- **TTS Triggering:** Dialogue and item audio are generated on demand when played (or pre-fetched in background on Stage 1 entry without blocking lesson display), so learners never wait on 10 sequential TTS requests before seeing a lesson.
- **Hybrid Mic + Text in Live Teacher:** Because browsers (including iOS Safari over plain `http://`) block `navigator.mediaDevices.getUserMedia` outside `https://` or `localhost`, the Live Teacher room always provides a text input alongside the mic button (`sendRealtimeInput({ text })`), so the teacher still speaks aloud (`24kHz` PCM via `AudioContext`) even when mic capture is unavailable.
- **Lesson Lifecycle, Stepper & Mastery Rules (designer's call):**
  - `lesson.stage` tracks `'immerse' | 'explain' | 'practice' | 'speak' | 'completed'`. All 4 stepper tabs are clickable anytime on v2 lessons so learners can revisit notes or jump ahead without exam-like lockouts.
  - Stage 3 still updates spaced-repetition `item.dueAt` immediately as each exercise is answered (hints don't increase mastery; mistakes re-queue once).
  - `lesson.status` stays `'in_progress'` until the learner finishes or skips Stage 4 (so if they quit after Stage 3, **Course Home → Continue lesson** resumes right at Stage 4 `Speak with AI Teacher`). For legacy v1 lessons (no `dialogue`), finishing Stage 3 marks `status: 'completed'`.
  - **Past Lessons on Course Home:** `CourseHomePage` adds a **Lessons** list showing all lessons (topic, level, status/stage) so learners can reopen completed lessons anytime to review Stage 1 dialogues, Stage 2 teaching notes, or replay Stage 4 voice roleplay. Reopening Stage 3 when all exercises are already answered shows `SessionSummaryCard` with a link to Stage 4 (no double mastery scoring).

## How it works

### 1. Settings: Gemini Models & Voice Preferences

Under **AI Provider & API Key → Google Gemini**:
- **Lesson & Placement Model** dropdown + custom input:
  - `gemini-3.8-flash` (Balanced, Free Tier — default)
  - `gemini-3.5-flash-lite` (Fastest, high Free Tier quota)
  - `gemini-3.1-flash-lite` (Lightweight, Free Tier)
  - Custom model ID input
- **Voice Teacher Model:** `gemini-3.8-live` (Free Tier — shown for transparency).
- **Lesson Audio Voice:** Toggle `"Use Gemini HD Voice (gemini-3.8-flash-lite-tts)"` (on by default when Gemini key is set) + voice selector (`Sulafat` warm, `Kore` clear, `Puck` upbeat, `Achernar` soft).

### 2. Lesson Generation & 4-Stage Lesson Experience

`generateLesson` now returns:
- `dialogue`: `{ title: string; setting: string; lines: Array<{ speaker: string; text: string; translation: string; romanization?: string }> }` (4–6 natural lines incorporating the 8 target items).
- `teachingNotes`: `{ overview: string; patterns: Array<{ title: string; explanation: string; example: string }>; culturalTip: string }` (all explanations written in `nativeLanguage`).
- `roleplayPrompt`: `{ scenario: string; teacherRole: string; learnerGoal: string }` (used to prime Stage 4's Live AI Teacher).
- `items`: 8 vocabulary/chunk items (as in v1).
- `exercises`: 10 exercises covering all 8 items & 4 types (as in v1).

**Lesson Runner UI (`/lesson/:lessonId`):**
A 4-step stepper at the top (`1. Immerse` → `2. Explain` → `3. Practice` → `4. Speak`):
- **Stage 1 — Immerse:** Displays the contextual mini-dialogue. Each line has a Play button (Gemini TTS -> cached WAV -> Web Speech fallback) and a `"Show translation"` toggle (hidden by default to encourage listening/reading comprehension first, or `"Show all translations"`). Button: `"Continue to Explanation"`.
- **Stage 2 — Explain & Notice:** Shows the teacher's `overview`, expandable/clean `patterns` cards (in `nativeLanguage`), `culturalTip`, and the 8 vocabulary cards with **Listen** buttons. Button: `"Start Practice"`.
- **Stage 3 — Practice:** Runs the existing `ExerciseRunner` (using the upgraded `AudioService` so listening & prompt audio use Gemini TTS when available). When all exercises are finished, `lesson.stage` advances to `'speak'` (and for legacy v1 lessons with no dialogue, `lesson.status` is marked `'completed'`). If Stage 3 is reopened after all exercises are already answered, it displays `SessionSummaryCard` with a `"Continue to Live Teacher"` button.
- **Stage 4 — Speak with AI Teacher:** Launches an embedded Live AI Teacher session pre-seeded with the lesson's topic, 8 vocabulary items, `roleplayPrompt`, and CEFR level. Completing or clicking `"Finish Lesson"` marks `lesson.stage = 'completed'` and `lesson.status = 'completed'`. (If offline or missing a Gemini key, shows a clear notice + `"Finish Lesson"` button.)

*(Legacy v1 lessons without `dialogue` / `teachingNotes` jump straight to Stage 3 cleanly.)*

### 3. Standalone Live AI Voice Teacher (`/course/:courseId/live-teacher`)

Accessible directly from **Course Home** (`"Speak with AI Teacher"`) as well as Stage 4 of any lesson:
- **Pre-session setup:**
  - Pick **Mode:** `Guided Bilingual Coach` (recommended) or `Full Immersion Roleplay`.
  - Pick or type a **Topic / Scenario** (e.g. `"Free conversation"`, `"Ordering coffee"`, `"Job interview"`, or a custom scenario).
- **Active Live Session (`gemini-3.8-live`):**
  - Connects via `@google/genai` `ai.live.connect` (`httpOptions: { apiVersion: 'v1beta' }`, `responseModalities: [Modality.AUDIO]`, `inputAudioTranscription: {}`, `outputAudioTranscription: {}`, `speechConfig`).
  - **System instruction** enforces the chosen persona, CEFR `i+1` complexity, active use of the learner's target language, gentle recasting, and (in Coach mode) concise native-language explanations when the learner asks or struggles.
  - **Audio pipeline:**
    - Capture: `AudioContext` (16kHz mono PCM base64) streamed via `session.sendRealtimeInput({ audio: { data, mimeType: 'audio/pcm;rate=16000' } })` with Push-to-Talk or Continuous Mic toggle, sending `{ audioStreamEnd: true }` when mic stops.
    - Playback: Queues incoming 24kHz PCM chunks smoothly into Web Audio `AudioContext`; clears queue immediately if `serverContent.interrupted` is true.
  - **Quick Teacher Actions (via `sendRealtimeInput({ text })`):**
    - `"Please repeat that more slowly"`
    - `"Explain that in <Native Language>"` (Coach mode)
    - `"Give me a hint on how to reply"`
  - **Live Transcript:** Displays alternating Learner / Teacher speech bubbles from `inputTranscription` and `outputTranscription`, plus a text input bar to reply by typing anytime (or when mic is blocked over plain `http://`).

## Data Model Changes (Dexie v2)

- `profiles`: add optional `geminiModel?: string` (defaults to `'gemini-3.8-flash'`), `ttsEnabled?: boolean` (defaults to `true`), `ttsVoice?: string` (defaults to `'Sulafat'`).
- `lessons`: add optional `stage?: 'immerse' | 'explain' | 'practice' | 'speak' | 'completed'`, `dialogue?: LessonDialogue`, `teachingNotes?: LessonTeachingNotes`, `roleplayPrompt?: LessonRoleplayPrompt`.
- New table `audioCache`: `key` (primary key: `${lang}:${voice}:${text}`), `mimeType`, `base64Data`, `createdAt` (FIFO cap: 200 entries).
- `ProfileBackupSchema`: remains backward-compatible with v1 (`formatVersion: 1`, optional v2 lesson fields; `audioCache` and API keys are never exported).

## Error handling

- Missing Gemini key when opening Live Teacher or enabling HD TTS → clear link to Settings; HD TTS silently falls back to browser `speechSynthesis`.
- Mic permission denied or unavailable (e.g. non-HTTPS on iOS Safari) → non-blocking banner explaining why mic is unavailable, keeping the Live Teacher text + audio-output mode fully usable.
- WebSocket disconnect or quota error during Live session → clean status banner with `"Reconnect"` button.

## Testing

- Unit tests: updated `GeneratedLessonWireSchema` (validates `dialogue`, `teachingNotes`, `roleplayPrompt`, plus backward compatibility), `aiConfig` helpers for Gemini model selection, PCM audio encoding/decoding utilities, and `audioCache` FIFO eviction in Dexie.
- Service tests: `geminiTtsService` (`gemini-3.8-flash-lite-tts` + IndexedDB caching + fallback), `geminiLiveClient` (mocked `ai.live.connect` verifying `gemini-3.8-live`, `Modality.AUDIO`, transcriptions, system instruction for Coach vs Immersion, and `interrupted` callback).
- Component tests: 4-stage `LessonPage` progression (`Immerse` → `Explain` → `Practice` → `Speak`), `LiveTeacherPage` (mode toggle, text fallback when `mediaDevices` unavailable, transcript updates), and `SettingsPage` Gemini model picker.
- Manual smoke test over HTTPS (`tailscale serve` or `localhost`) with a real Gemini key before finishing v2.
