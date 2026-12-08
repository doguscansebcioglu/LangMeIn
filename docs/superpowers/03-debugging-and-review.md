# 03 — Debugging & Review Skills

These five skills govern **root-cause debugging, peer review, evidence verification, and branch integration**.

---

## 1. `systematic-debugging`
- **Source:** [`.agents/skills/systematic-debugging/SKILL.md`](../../.agents/skills/systematic-debugging/SKILL.md)
- **Purpose:** Stops "shotgun debugging" (guessing fixes randomly) by enforcing a scientific 4-phase root cause investigation.
- **The Iron Law:**
  > `NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST`
- **The Four Phases:**
  1. **Phase 1 — Root Cause Investigation:** Read full stack traces/errors carefully, reproduce consistently, check recent git changes, and trace data flow backward to the source.
  2. **Phase 2 — Pattern Analysis:** Compare against working examples in the codebase, read reference implementations completely, and list all differences.
  3. **Phase 3 — Hypothesis & Testing:** Form a single specific hypothesis ("X fails because Y") and test it with the smallest possible diagnostic check.
  4. **Phase 4 — Implementation (via TDD):** Write a failing reproduction test first, apply a single fix at the root cause, and verify.

---

## 2. `requesting-code-review`
- **Source:** [`.agents/skills/requesting-code-review/SKILL.md`](../../.agents/skills/requesting-code-review/SKILL.md)
- **Purpose:** Catches architectural drift, missed requirements, and bugs early by dispatching an independent code-reviewer subagent.
- **When to Use:** After each task in `subagent-driven-development`, after completing a major feature, or before merging to `main`.
- **How It Works:**
  1. Captures `BASE_SHA` and `HEAD_SHA`.
  2. Dispatches a fresh subagent using the `code-reviewer.md` template with `{DESCRIPTION}`, `{PLAN_OR_REQUIREMENTS}`, `{BASE_SHA}`, and `{HEAD_SHA}`.
  3. Triages feedback into **Critical** (fix immediately), **Important** (fix before proceeding), and **Minor** (note for later).

---

## 3. `receiving-code-review`
- **Source:** [`.agents/skills/receiving-code-review/SKILL.md`](../../.agents/skills/receiving-code-review/SKILL.md)
- **Purpose:** Replaces performative agreement ("You're absolutely right!") with rigorous technical evaluation when receiving code review comments from humans or subagents.
- **When to Use:** Whenever receiving review feedback, especially if suggestions are ambiguous or questionable.
- **How It Works:**
  1. **Read & Understand:** Restate the technical requirement or ask for clarification on unclear items *before* touching any code.
  2. **Verify & Evaluate:** Check the suggestion against actual codebase reality—does it break existing behavior or violate YAGNI?
  3. **Respond or Push Back:** Acknowledge valid points concisely with technical facts, or push back with clear reasoning if the reviewer's suggestion is flawed.
  4. **Implement One by One:** Apply and test each verified change individually.

---

## 4. `verification-before-completion`
- **Source:** [`.agents/skills/verification-before-completion/SKILL.md`](../../.agents/skills/verification-before-completion/SKILL.md)
- **Purpose:** Prevents false claims of success ("That should fix it!", "All tests pass!") without proof in the current message.
- **The Iron Law:**
  > `NO COMPLETION CLAIMS WITHOUT FRESH VERIFICATION EVIDENCE`
- **The 5-Step Gate Function:**
  1. **IDENTIFY:** Which command proves this claim? (e.g., `pytest`, `npm test`, `npm run build`)
  2. **RUN:** Execute the full command fresh right now.
  3. **READ:** Inspect the complete output, exit code, and failure count.
  4. **VERIFY:** Confirm the output actually proves the claim.
  5. **CLAIM:** Only then state completion alongside the evidence.

---

## 5. `finishing-a-development-branch`
- **Source:** [`.agents/skills/finishing-a-development-branch/SKILL.md`](../../.agents/skills/finishing-a-development-branch/SKILL.md)
- **Purpose:** Cleanly wraps up feature work once implementation is complete.
- **When to Use:** When all tasks are done and you are ready to integrate or wrap up the branch.
- **How It Works:**
  1. **Verify Tests:** Runs the full test suite; stops immediately if any test fails.
  2. **Detect Environment:** Checks whether you are in a normal checkout, a named-branch worktree, or a detached HEAD worktree.
  3. **Confirm Base Branch:** Confirms the target base branch (`main`, `dev`, etc.).
  4. **Present Options:** Offers a clear menu:
     - Merge back to `<base-branch>` locally
     - Push and create a Pull Request
     - Keep the branch as-is (handle later)
     - Discard this work
  5. **Execute & Clean Up:** Performs the chosen action and safely removes temporary git worktrees if applicable.
