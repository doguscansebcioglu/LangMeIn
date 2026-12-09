# LangMeIn v4 — Adaptive Curriculum Live Teacher Plan

**Goal:** Implement curriculum-driven, topic-free grammar tutoring on `gemini-3.8-live` with strict mastery gating, active error correction, graceful `deferred` handling, persistent `grammarProgress` & `teacherNotes` in Dexie v3, `NON_BLOCKING` live tool calls, and a live Teacher Whiteboard.

**Constraints:** Windows PowerShell 5.1 (`;`), strict `@google/genai` `3.8.0` `Behavior.NON_BLOCKING` & `sendToolResponse`, browser-only IndexedDB storage, backward-compatible `ProfileBackupSchema`, non-interactive `npx vitest run`.

---

### Task 1: Domain Types, Backup Schema, Ordered CEFR Grammar Units & Selection Engine

**Files:**
- Modify: `src/domain/types.ts`
- Modify: `src/domain/schemas.ts`
- Create: `src/content/grammarCurriculum.ts`
- Create: `src/content/__tests__/grammarCurriculum.test.ts`

### Task 2: Dexie v3 (`grammarProgress`, `teacherNotes`) + Repository + Backup Export/Import

**Files:**
- Modify: `src/db/database.ts`
- Modify: `src/db/repository.ts`
- Modify: `src/db/backup.ts`
- Modify: `src/db/__tests__/repository.test.ts`
- Modify: `src/db/__tests__/backup.test.ts`

### Task 3: `NON_BLOCKING` Live Tool Calling (`geminiLiveClient.ts`) & Adaptive Pedagogical Prompts (`prompts.ts`)

**Files:**
- Modify: `src/services/geminiLiveClient.ts`
- Modify: `src/services/prompts.ts`
- Modify: `src/services/__tests__/geminiLiveClient.test.ts`
- Modify: `src/services/__tests__/prompts.test.ts`

### Task 4: Adaptive UI — Teacher Whiteboard, Notebook, Topic-Free `LiveTeacherPage` & `CourseHomePage` Progress

**Files:**
- Modify: `src/components/LiveTeacherRoom.tsx`
- Modify: `src/pages/LiveTeacherPage.tsx`
- Modify: `src/pages/CourseHomePage.tsx`
- Modify: `src/pages/__tests__/LiveTeacherPage.test.tsx`

### Task 5: Full Verification (`tsc`, `vitest`, `vite build`), Commit, Push & Restart Preview Server
