# 02 — Development & Execution Skills

These four skills govern **how code is written, isolated, and parallelized** during implementation.

---

## 1. `test-driven-development` (TDD)
- **Source:** [`.agents/skills/test-driven-development/SKILL.md`](../../.agents/skills/test-driven-development/SKILL.md)
- **Purpose:** Enforces strict Red-Green-Refactor discipline for every feature, bugfix, or behavior change.
- **The Iron Law:**
  > `NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST`
- **How It Works:**
  1. **RED:** Write a focused test showing the desired behavior or reproducing the bug.
  2. **Verify RED:** Run the test and watch it fail for the expected reason (missing feature/bug, not syntax error). If you didn't watch it fail, you don't know if the test actually tests the right thing.
  3. **GREEN:** Write the minimal production code required to make the test pass.
  4. **Verify GREEN:** Run the test suite to confirm all tests pass.
  5. **REFACTOR:** Clean up duplication and structure while keeping tests green.
  - *Strict Enforcement:* If production code is written before a failing test, the skill requires deleting it and starting over from the test.

---

## 2. `subagent-driven-development`
- **Source:** [`.agents/skills/subagent-driven-development/SKILL.md`](../../.agents/skills/subagent-driven-development/SKILL.md)
- **Purpose:** Executes an implementation plan with maximum quality by giving every task a **fresh, isolated subagent context** and its own **per-task review**.
- **When to Use:** When executing an implementation plan with mostly independent tasks (the recommended default over inline `executing-plans`).
- **How It Works:**
  - **Implementer Subagent per Task:** Dispatches a clean subagent with only the curated context needed for that single task (preventing context window pollution).
  - **Per-Task Review Subagent:** Immediately after each task, dispatches a reviewer subagent to verify both **spec compliance** and **code quality**.
  - **Broad Final Review:** Once all tasks pass their individual gates, runs a whole-branch review before completion.

---

## 3. `dispatching-parallel-agents`
- **Source:** [`.agents/skills/dispatching-parallel-agents/SKILL.md`](../../.agents/skills/dispatching-parallel-agents/SKILL.md)
- **Purpose:** Speeds up debugging or implementation when facing **2 or more unrelated tasks or failures** that do not share state.
- **When to Use:**
  - 3+ test files failing with different root causes
  - Multiple independent subsystems broken simultaneously
  - Independent research or implementation tasks that don't touch the same files
- **How It Works:**
  1. Groups problems into independent domains.
  2. Crafts a narrow, self-contained prompt for each domain.
  3. Dispatches subagents concurrently via `invoke_subagent`.
  4. Integrates and verifies all changes once the parallel agents return.

---

## 4. `using-git-worktrees`
- **Source:** [`.agents/skills/using-git-worktrees/SKILL.md`](../../.agents/skills/using-git-worktrees/SKILL.md)
- **Purpose:** Protects your current working branch by ensuring feature implementation happens in an isolated workspace.
- **When to Use:** Before starting feature work or executing an implementation plan.
- **How It Works:**
  1. **Detect Existing Isolation:** Checks `git rev-parse --git-dir` vs `--git-common-dir` (with a submodule guard) to see if you are already inside a linked worktree.
  2. **Ask Consent:** Checks if you want an isolated worktree created.
  3. **Create Worktree:** Prefers native platform worktree tools first, falling back to `git worktree add` and running project dependency setup (`npm install`, `cargo build`, etc.) and baseline tests.
