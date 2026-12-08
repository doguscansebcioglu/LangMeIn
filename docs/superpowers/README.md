# Superpowers Skills Reference Guide

**Superpowers** (`obra/superpowers` v7.0.2) is an engineering workflow framework for AI coding agents. Rather than jumping straight into writing code on assumptions, Superpowers enforces a disciplined lifecycle: **understand first, plan in bite-sized testable steps, execute with strict TDD, review continuously, and verify with fresh evidence before claiming completion.**

---

## End-to-End Workflow

```mermaid
flowchart TD
    Start["User Request"] --> Bootstrap["using-superpowers (Bootstrap)"]
    Bootstrap --> NewFeature{"New Feature or Bug?"}

    NewFeature -- "Feature / Change" --> Brainstorm["brainstorming (Clarify & Design Doc)"]
    Brainstorm --> WritePlan["writing-plans (Bite-Sized Task Plan)"]
    WritePlan --> Worktree["using-git-worktrees (Isolated Workspace)"]
    Worktree --> ExecMode{"Execution Mode"}

    ExecMode -- "Subagents (Recommended)" --> SDD["subagent-driven-development"]
    ExecMode -- "Single Context (Inline)" --> Inline["executing-plans"]

    SDD --> TDD["test-driven-development (Red -> Green -> Refactor)"]
    Inline --> TDD
    TDD --> ReqReview["requesting-code-review / receiving-code-review"]

    NewFeature -- "Bug / Failure" --> Parallel{"Multiple Unrelated Bugs?"}
    Parallel -- "Yes" --> Dispatch["dispatching-parallel-agents"]
    Parallel -- "No" --> Debug["systematic-debugging (4-Phase Root Cause)"]
    Dispatch --> Debug
    Debug --> TDD

    ReqReview --> Verify["verification-before-completion (Fresh Command Evidence)"]
    Verify --> Finish["finishing-a-development-branch (Merge / PR / Cleanup)"]
```

---

## Documentation Index

- **[01 — Process & Planning](./01-process-and-planning.md)**
  - [`using-superpowers`](../../.agents/skills/using-superpowers/SKILL.md)
  - [`brainstorming`](../../.agents/skills/brainstorming/SKILL.md)
  - [`writing-plans`](../../.agents/skills/writing-plans/SKILL.md)
  - [`executing-plans`](../../.agents/skills/executing-plans/SKILL.md)
- **[02 — Development & Execution](./02-development-and-execution.md)**
  - [`test-driven-development`](../../.agents/skills/test-driven-development/SKILL.md)
  - [`subagent-driven-development`](../../.agents/skills/subagent-driven-development/SKILL.md)
  - [`dispatching-parallel-agents`](../../.agents/skills/dispatching-parallel-agents/SKILL.md)
  - [`using-git-worktrees`](../../.agents/skills/using-git-worktrees/SKILL.md)
- **[03 — Debugging & Review](./03-debugging-and-review.md)**
  - [`systematic-debugging`](../../.agents/skills/systematic-debugging/SKILL.md)
  - [`requesting-code-review`](../../.agents/skills/requesting-code-review/SKILL.md)
  - [`receiving-code-review`](../../.agents/skills/receiving-code-review/SKILL.md)
  - [`verification-before-completion`](../../.agents/skills/verification-before-completion/SKILL.md)
  - [`finishing-a-development-branch`](../../.agents/skills/finishing-a-development-branch/SKILL.md)
- **[04 — Meta & Diagnostics](./04-meta-and-diagnostics.md)**
  - [`writing-skills`](../../.agents/skills/writing-skills/SKILL.md)
  - [`diagnosing-superpowers`](../../.agents/skills/diagnosing-superpowers/SKILL.md)

---

## Quick Summary Table

| Category | Skill | When It Triggers | Core Rule |
| :--- | :--- | :--- | :--- |
| **Process & Planning** | `using-superpowers` | Every session start | Check and invoke relevant skills *before* any response or action. |
| **Process & Planning** | `brainstorming` | Before building or changing anything non-trivial | Clarify requirements, propose approaches, get design approval before coding. |
| **Process & Planning** | `writing-plans` | After design approval or given a multi-step spec | Break work into right-sized, independently testable tasks with exact file paths and tests. |
| **Process & Planning** | `executing-plans` | Running a plan inline in the current session | Execute all tasks continuously using a ledger and strict TDD, with one review at the end. |
| **Development & Execution** | `test-driven-development` | Implementing any feature, bugfix, or refactor | **Iron Law:** No production code without a watched failing test first (`RED -> GREEN -> REFACTOR`). |
| **Development & Execution** | `subagent-driven-development` | Executing a plan with independent tasks via subagents | Dispatch a fresh implementer subagent + reviewer subagent per task, plus a final review. |
| **Development & Execution** | `dispatching-parallel-agents` | Facing 2+ independent bugs, test failures, or tasks | Dispatch one isolated subagent per independent problem domain concurrently. |
| **Development & Execution** | `using-git-worktrees` | Starting feature work or executing plans | Isolate the workspace using native worktree tools or `git worktree` before touching code. |
| **Debugging & Review** | `systematic-debugging` | Any bug, test failure, or unexpected behavior | **Iron Law:** No fixes without root cause investigation first (4 phases). |
| **Debugging & Review** | `requesting-code-review` | After tasks, major features, or before merging | Dispatch a fresh-context code reviewer subagent with `BASE_SHA` and `HEAD_SHA`. |
| **Debugging & Review** | `receiving-code-review` | When given review comments or feedback | Verify feedback against the codebase before implementing; no performative praise; push back when wrong. |
| **Debugging & Review** | `verification-before-completion` | Before claiming anything works, passes, or is done | **Iron Law:** Run the verification command fresh in the current turn and read its output before claiming success. |
| **Debugging & Review** | `finishing-a-development-branch` | Implementation complete and tests pass | Verify full test suite, detect worktree/branch state, present merge/PR options, and clean up. |
| **Meta & Diagnostics** | `writing-skills` | Creating or editing agent skills | Apply TDD to documentation: run pressure scenarios with subagents first, then write the skill to close loopholes. |
| **Meta & Diagnostics** | `diagnosing-superpowers` | Investigating why a session went wrong or was slow/costly | Inspect session transcripts on disk and produce an evidence-backed report where every finding cites `path:line`. |
