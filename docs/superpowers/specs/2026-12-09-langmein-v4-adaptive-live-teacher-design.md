# LangMeIn v4 — Adaptive Curriculum-Driven Live AI Teacher, Persistent Memory & Live Whiteboard

Status: approved
Date: 2026-12-09
Builds on: [LangMeIn v3 Curriculum](./2026-12-09-langmein-v3-curriculum-design.md)

## Intent

Upgrade the **Live AI Teacher** from a topic-selected chat widget into a true **autonomous, memory-backed private language tutor** that:
1. Requires **zero topic selection** — automatically loads and teaches sequenced CEFR grammar units matching the learner's current course level;
2. Enforces strict pedagogical rules (**no skipping ahead before true mastery**, **explicit active correction on every grammar error**, and **empathetic deferral `"revisit later"` when persistently stuck**);
3. Maintains a persistent **Teacher Notebook** across sessions in IndexedDB (`grammarProgress` + `teacherNotes`) updated live via `gemini-3.8-live` `NON_BLOCKING` function calling, complete with an in-call **Teacher Whiteboard**.

## Pedagogical Guardrails

1. **Mastery Gate:** The AI teacher MUST verify that the learner produces 2–3 unassisted, accurate sentences applying the active grammar rule before marking the unit `mastered` and moving to the next curriculum unit.
2. **Active Correction Rule:** Mistakes are never brushed past. The teacher clearly contrasts the mistake with the target form, explains *why* briefly in `nativeLanguage` (in Guided Coach mode, or simple `i+1` modeling in Immersion mode), asks the learner to try again, and logs persistent error patterns in `teacherNotes`.
3. **Graceful Deferral (`deferred`):** If the learner struggles 3+ consecutive times on the same grammar target or expresses frustration, the teacher validates their effort, suggests revisiting later (*"Let's pause this and come back to it later"*), marks the unit `deferred`, logs a specific teacher note, and smoothly moves to the next approachable unit.
4. **Cross-Session Teacher Memory:** Prior `teacherNotes` (repeating mistakes, strengths, personal context, deferred units) are injected into `systemInstruction` on every session start so the teacher resumes naturally like a human tutor.

## Technical Design

### 1. Sequenced Grammar Units (`src/content/grammarCurriculum.ts`)
- Ordered CEFR grammar units (`A1`..`C2`) per supported language (`en, de, es, fr, it, ja, tr`), each with `{ id, language, level, order, title, summary, keyRule, targetPatterns, commonTrap }`.
- Pure helper `selectNextCurriculumUnit(units, progressList)` picks the active `'in_progress'` unit, or next `'not_started'` unit at the learner's level, or a `'deferred'` unit to revisit.

### 2. Dexie v3 Schema & Repository (`src/db/database.ts`, `src/db/repository.ts`)
- `grammarProgress`: `id` (`${courseId}:${unitId}`), `courseId`, `unitId`, `level`, `status` (`'not_started' | 'in_progress' | 'mastered' | 'deferred'`), `updatedAt`, `reason?`.
- `teacherNotes`: `id`, `courseId`, `category` (`'mistake' | 'strength' | 'preference' | 'session_summary'`), `content`, `unitId?`, `resolved?`, `createdAt`.
- Backup schema (`formatVersion: 1`) gains optional `grammarProgress` & `teacherNotes` arrays while preserving full v1 compatibility.

### 3. Live `NON_BLOCKING` Tool Calling (`src/services/geminiLiveClient.ts`)
- Passes 4 `FunctionDeclaration`s with `behavior: Behavior.NON_BLOCKING`:
  - `update_grammar_status({ unitId, status, reason? })`
  - `record_teacher_note({ category, note, unitId? })`
  - `show_whiteboard_card({ title, explanation, correctExample, incorrectExample? })`
  - `save_vocab_to_review({ term, translation, example })`
- Parses `message.toolCall?.functionCalls`, dispatches `onToolCall` callbacks to update Dexie + React Whiteboard state in real time, and responds with `session.sendToolResponse({ functionResponses })`.

### 4. UI Upgrades (`LiveTeacherPage.tsx`, `LiveTeacherRoom.tsx`, `CourseHomePage.tsx`)
- **Topic-Free Adaptive Curriculum Mode (Default):** Start teaching immediately at the next CEFR grammar unit (`"Start Adaptive Grammar Lesson"`), plus optional `"Free Topic / Roleplay"` mode toggle.
- **Live Whiteboard Panel:** Displays live grammar cards, contrast examples (`❌ vs ✅`), saved review vocabulary, and unit status transitions (`Practicing → Mastered / Deferred`).
- **Teacher Notebook View & CEFR Grammar Progress Bar:** Shows remembered teacher notes across sessions and exact progress (`X / Y` mastered in current level) on both `LiveTeacherPage` and `CourseHomePage`.
