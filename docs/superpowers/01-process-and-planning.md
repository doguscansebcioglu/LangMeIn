# 01 — Process & Planning Skills

These four skills govern **how the agent thinks, clarifies, plans, and coordinates** before and during implementation.

---

## 1. `using-superpowers`
- **Source:** [`.agents/skills/using-superpowers/SKILL.md`](../../.agents/skills/using-superpowers/SKILL.md)
- **Purpose:** The bootstrap meta-skill that activates at the start of every conversation.
- **How It Works:**
  - Forces the agent to check if any skill matches the user's request **before** replying, asking clarifying questions, or exploring files.
  - Establishes **Skill Priority**: process skills (`brainstorming`, `systematic-debugging`) always run before domain/implementation skills.
  - Maps generic skill actions (like "create a todo" or "dispatch a subagent") to Antigravity's native tools (`write_file` task artifacts and `invoke_subagent`).

---

## 2. `brainstorming`
- **Source:** [`.agents/skills/brainstorming/SKILL.md`](../../.agents/skills/brainstorming/SKILL.md)
- **Purpose:** Prevents the agent from building the wrong thing based on thin assumptions.
- **When to Use:** Before creating features, building components, modifying behavior, or planning anything non-trivial.
- **How It Works:**
  1. **Look Before You Ask:** Reads existing code and context first so it never asks questions the codebase already answers.
  2. **Clarify & Propose Approaches:** Asks focused questions about missing requirements, then lays out distinct approaches with trade-offs so you can choose one.
  3. **Write a Design Doc:** Drafts a short or full design spec and gets your explicit approval.
  4. **Handoff:** Once approved, automatically transitions into `writing-plans`.

---

## 3. `writing-plans`
- **Source:** [`.agents/skills/writing-plans/SKILL.md`](../../.agents/skills/writing-plans/SKILL.md)
- **Purpose:** Turns an approved design or specification into a concrete, step-by-step engineering plan saved to `docs/superpowers/plans/YYYY-MM-DD-<feature-name>.md`.
- **When to Use:** Whenever you have a spec or requirements for a multi-step task, before touching code.
- **How It Works:**
  - **File Structure Mapping:** Locks in which files will be created or modified and their single responsibilities.
  - **Task Right-Sizing:** Groups work into the smallest independently testable units worth a review gate.
  - **Checkable Granularity:** Breaks every task into explicit steps:
    1. Write the failing test
    2. Run it to verify it fails
    3. Write minimal code to pass
    4. Run tests to verify green
    5. Commit

---

## 4. `executing-plans`
- **Source:** [`.agents/skills/executing-plans/SKILL.md`](../../.agents/skills/executing-plans/SKILL.md)
- **Purpose:** Executes an implementation plan **inline** within the current session (without spawning a separate subagent per task).
- **When to Use:** When you choose inline execution (to save token cost compared to subagent-per-task) or when subagent tools aren't used.
- **How It Works:**
  - **Continuous Execution:** Runs through all tasks in the plan without pausing to ask "Should I continue?" after each task.
  - **Ledger & Rulings:** Maintains a live ledger of progress and records any ambiguity resolutions as explicit `Ruling: <decision> — <why> — <cost if wrong>`.
  - **Four Stop Conditions Only:** Only pauses for destructive operations, security-sensitive actions, external side effects (push/publish), or a fundamentally broken plan.
  - **Final Review:** Dispatches one fresh-context review of the entire branch at the end.
