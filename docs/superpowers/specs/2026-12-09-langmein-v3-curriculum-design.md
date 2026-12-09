# LangMeIn v3 — Research-Backed Markdown Curriculum Library, Interactive Cheat Sheets & AI Grounding

Status: approved
Date: 2026-12-09
Builds on: [LangMeIn v2 Design](./2026-12-09-langmein-v2-design.md)

## Intent

Embed deeply researched, authoritative **Markdown (`.md`) educational guides, CEFR A1–C2 progression roadmaps, and scannable language Cheat Sheets** directly inside both the repository and the LangMeIn application, so learners can study grammar & survival chunks offline anytime and both AI lesson generation and the Live AI Teacher ground their instruction in authentic, level-appropriate linguistics.

## Research Summary Integrated

1. **Second-Language Acquisition (SLA) Pillars:** Combines Comprehensible Input (`i+1`), the Lexical Approach (collocations & functional chunks), Spaced Repetition (`Ebbinghaus` spacing curve: ~1d → 3d → 7d → 14d+), Guided Discovery (`noticing`), and Interactional Recasting.
2. **CEFR Vocabulary & Guided Learning Hours (GLH):** `A1` (~90–100h, 500–1,000 word families), `A2` (~180–200h, 1,000–2,000), `B1` (~350–400h, 2,000–3,500), `B2` (~500–600h, 4,000–5,000), `C1` (~700–800h, 8,000–10,000), `C2` (~1,000–1,200+h, 16,000+).
3. **Language-Specific Structural Focuses & Error Traps:**
   - **English (`en`):** Definite/indefinite/zero articles, tense-aspect contrasts (Present Perfect vs Past Simple), phrasal verbs, conditionals, inversion/clefting.
   - **German (`de`):** V2 / verb-final subordinate word order, 4 cases (`Nominativ, Akkusativ, Dativ, Genitiv`), *Perfekt* vs *Präteritum*, two-way prepositions, adjective endings, *Konjunktiv II*.
   - **Spanish (`es`):** *Ser* vs *Estar*, *Por* vs *Para*, Preterite vs Imperfect aspect, object pronoun clitics, Present/Imperfect Subjunctive.
   - **French (`fr`):** Phonology & silent endings/liaisons, partitive articles (`du, de la, des` → `de` in negatives), *Passé Composé* vs *Imparfait* (`être/avoir` auxiliaries), pronouns `y` & `en`, Subjunctive.
   - **Italian (`it`):** Phonetic consistency & geminates, gender/number agreement, articulated prepositions (`al, nel, sul`), *Passato Prossimo* vs *Imperfetto*, clitics & *ci/ne*, *Congiuntivo*.
   - **Japanese (`ja`):** Kana (Hiragana/Katakana) & Kanji progression mapped to JLPT `N5→A1` through `N1→C1`, particles (`wa` vs `ga`, `o`, `ni` vs `de`), politeness registers (`Teineigo` vs plain vs `Keigo`), giving/receiving verbs.
   - **Turkish (`tr`):** 2-way & 4-way Vowel Harmony, Consonant Softening (*K, T, P, Ç*), agglutinative case stack order (`root + plural + possessive + case`), `-iyor` / `-di` / `-miş` evidentiality / aorist `-ir`, *İzafet* noun compounds.

## Architecture & UX

1. **Single Authoritative `.md` Source (`src/content/curriculum/` + `docs/curriculum-index.md`):**
   - `pedagogy-and-cefr-roadmap.md` — SLA science, study habits, spaced repetition guide, and CEFR hours/word-family targets.
   - `<lang>-cheatsheet.md` (`en, de, es, fr, it, ja, tr`) — Scannable quick-reference cheat sheet (pronunciation/script, pronouns/articles/cases, verb matrix, 25+ survival lexical chunks, connector bank, and common error fixes).
   - `<lang>-curriculum-guide.md` (`en, de, es, fr, it, ja, tr`) — Comprehensive `A1 → C2` grammar progression, phonology hurdles, native-transfer pitfalls, pragmatics/register norms, and Live AI Teacher conversation scenarios.
2. **Pure React JSX Markdown Renderer (`src/components/MarkdownView.tsx`):**
   - Renders `#/##/###` headings (with slug IDs for jump-to-section), GFM Markdown tables, bullet & numbered lists, `> callout` quotes, fenced code blocks, and inline `**bold**`, `*italic*`, `` `code` `` safely with zero HTML injection (`dangerouslySetInnerHTML` never used) and zero heavy runtime dependencies.
3. **In-App Cheat Sheets & Study Guides Page (`/course/:courseId/guides`):**
   - Linked from **Course Home → "Cheat Sheets & Study Guides"**.
   - Three tabs (`Quick Cheat Sheet`, `A1–C2 Curriculum Guide`, `Learning Method Playbook`), table-of-contents jump pills, course level highlight banner, and direct link to practice with the Live AI Teacher.
4. **In-Lesson & AI Prompt Grounding:**
   - **Stage 2 (`Explain & Notice`)** renders explanation overview, grammar patterns, and cultural tip through `MarkdownView` and includes a collapsible **"Quick Language Cheat Sheet"** panel so learners can reference grammar/case/particle tables mid-lesson.
   - **`src/content/curriculumRegistry.ts`** supplies `getLanguageCurriculumFocus(targetLanguage, level)` used by `buildLessonPrompts` and `buildLiveTeacherSystemInstruction` so generated lessons and Live Teacher sessions consistently target that language's CEFR grammar milestones and high-frequency traps.
