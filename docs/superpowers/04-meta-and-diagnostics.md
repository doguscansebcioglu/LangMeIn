# 04 — Meta & Diagnostics Skills

These two skills are used to **author new skills** and **investigate agent sessions when something goes wrong**.

---

## 1. `writing-skills`
- **Source:** [`.agents/skills/writing-skills/SKILL.md`](../../.agents/skills/writing-skills/SKILL.md)
- **Purpose:** Applies **Test-Driven Development (TDD)** to creating and editing `SKILL.md` files so skills actually change agent behavior rather than sitting as ignored prose.
- **When to Use:** When creating a new skill, modifying an existing skill, or verifying that a skill works before deployment.
- **How It Works (Red-Green-Refactor for Documentation):**
  1. **RED (Baseline Without Skill):** Run a realistic "pressure scenario" with a subagent *without* the skill and document the exact rationalizations or mistakes the agent makes.
  2. **GREEN (Write Minimal Skill):** Write the `SKILL.md` specifically targeting those observed failures and rationalizations, then re-run the scenario to confirm the subagent now complies.
  3. **REFACTOR (Close Loopholes):** Test harder adversarial pressures, capture any new rationalizations, and tighten the skill's rules and Red Flags tables until compliance is rock-solid.

---

## 2. `diagnosing-superpowers`
- **Source:** [`.agents/skills/diagnosing-superpowers/SKILL.md`](../../.agents/skills/diagnosing-superpowers/SKILL.md)
- **Purpose:** Forensically investigates why an agent session went wrong—such as ignored plans, repeated work, skills that didn't trigger, high token cost, or slow execution—using on-disk session transcripts.
- **When to Use:** Whenever you ask "Why did the agent do that?", "Why did it take so long?", "Why didn't the skill fire?", or want to build an evidence-backed bug report.
- **Core Principle:**
  > Every finding must cite `path:line` from the transcript on disk. No citation, no finding.
- **How It Works:**
  1. **Problem Intake:** Pins down the exact session, turn range, expected behavior, and actual behavior.
  2. **Locate Transcripts:** Resolves the session and subagent logs on disk.
  3. **Parallel Triage:** Dispatches analyst subagents across 7 dimensions (`skill-timeline`, `plan-adherence`, `repeated-work`, `stumbles`, `quality-evidence`, `request-conflicts`, `cost-and-time`).
  4. **Evidence Report:** Generates a structured forensic report where every claim links to exact transcript lines, and optionally prepares a scrubbed bundle or GitHub issue.
