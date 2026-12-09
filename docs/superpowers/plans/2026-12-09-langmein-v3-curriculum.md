# LangMeIn v3 — Curriculum Markdown Library & In-App Cheat Sheets Plan

**Goal:** Author 15 deeply researched educational `.md` guides & cheat sheets covering SLA pedagogy and all 7 LangMeIn languages (`en, de, es, fr, it, ja, tr`), build a zero-dependency React JSX Markdown/GFM-table renderer (`MarkdownView`), create an offline-capable `StudyGuidesPage` (`/course/:courseId/guides`), add an inline Stage 2 cheat-sheet drawer, and ground AI lesson & Live Teacher prompts in per-language CEFR curriculum benchmarks.

**Constraints:** Windows PowerShell 5.1 (`;` separator), pure TypeScript/browser client code, zero `dangerouslySetInnerHTML`, clean Vite static imports (`?raw` or `import.meta.glob`), non-interactive tests via `npx vitest run`.

---

### Task 1: Author 15 Researched `.md` Curriculum & Cheat Sheet Files + Docs Index

**Files:**
- Create: `src/content/curriculum/pedagogy-and-cefr-roadmap.md`
- Create: `src/content/curriculum/{en,de,es,fr,it,ja,tr}-cheatsheet.md` (7 files)
- Create: `src/content/curriculum/{en,de,es,fr,it,ja,tr}-curriculum-guide.md` (7 files)
- Create: `docs/curriculum-index.md`

### Task 2: Safe JSX `MarkdownView` Component + Unit Tests

**Files:**
- Create: `src/components/MarkdownView.tsx`
- Create: `src/components/__tests__/MarkdownView.test.tsx`

- TDD tests verifying headings (`h1..h3` + anchor IDs), GFM pipe tables, bullet/numbered lists, blockquotes, fenced code blocks, and inline formatting (`**bold**`, `*italic*`, `` `code` ``), ensuring plain safe React nodes with no HTML execution.

### Task 3: Curriculum Registry (`src/content/curriculumRegistry.ts`) & Prompt Grounding (`src/services/prompts.ts`)

**Files:**
- Create: `src/content/curriculumRegistry.ts`
- Create: `src/content/__tests__/curriculumRegistry.test.ts`
- Modify: `src/services/prompts.ts`
- Modify: `src/services/__tests__/prompts.test.ts`

- Load all 15 `.md` files cleanly via Vite `?raw` eager glob, validate every `LanguageCode` has both a non-empty Cheat Sheet and Curriculum Guide, expose `getLanguageCurriculumFocus(targetLanguage, level)`, and inject CEFR grammar focus + high-yield error traps into `buildLessonPrompts` and `buildLiveTeacherSystemInstruction`.

### Task 4: `StudyGuidesPage`, `CourseHomePage`, `LessonPage` Stage 2 & `App.tsx` Routing

**Files:**
- Create: `src/pages/StudyGuidesPage.tsx`
- Create: `src/pages/__tests__/StudyGuidesPage.test.tsx`
- Modify: `src/pages/CourseHomePage.tsx`
- Modify: `src/pages/LessonPage.tsx`
- Modify: `src/App.tsx`

- Add `/course/:courseId/guides` route, `Cheat Sheets & Study Guides` card on `CourseHomePage`, collapsible Quick Cheat Sheet drawer + Markdown rendering inside Stage 2 (`Explain & Notice`) on `LessonPage`, run full `npx tsc --noEmit`, `npx vitest run`, `npm run build`, commit, push, and restart preview server.
