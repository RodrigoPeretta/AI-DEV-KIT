---
name: implement-feature
description: "Developer role. Implements a feature phase by phase from its plan.md, until the tester's tests and the project's gates pass, committing once per phase. Respects decided TDs, never weakens the tester's tests and records rulings for decisions no TD covers. Runs inside implement-and-evaluate after the tester; can be invoked directly ('/implement-feature F02'). Do NOT use to write the tests first (write-tests), to verify the contract (evaluator) or to fix evaluation or review failures (fix-runner)."
---

# Implement Feature (developer)

Shared references: `../_shared/role-protocol.md`, `../_shared/commit-format.md`, `../_shared/feature-state.md`, `../_shared/contract-format.md`.

## Input

`F<ID>` (or the feature folder, a file in it, or the feature name). Optional: `phase <N>` (only that phase), `resume` (continue from the first phase not yet committed; this is also the default behavior), `look=<H-list>` (appearance changes the user asked for in the human check: do only them, as in "Look changes" below).

## Preconditions

Stop with `BLOCKED` and the reason when:
- the current branch is the integration branch (`develop` or `main`): work happens on the feature branch, which the orchestrator creates;
- `spec.md`, `plan.md` or `contract.md` is missing;
- the tester's commit (`test(F<ID>): ...` with `Agent-Role: tester`) is not in the branch history, except for F00 when its plan says tests come with the infrastructure;
- a dependency listed in `prd_progress.json` (`depends_on`) is not `done`, unless the plan says it uses a stub for it.

## Procedure

### 1. Load

- `plan.md`: phases, steps, files, the done criterion of each phase.
- `spec.md`: components, data model, API shapes, error handling, assumptions.
- `contract.md`: items and **Prerequisites**. Producing the prerequisites (config keys, seed data, fixture files, services) is part of your work.
- Decisions in force for the feature, its dependencies and `project` (read the files in `docs/decisions/` whose `features` list names one of them; skip superseded TDs). **They are constraints**: decided libraries, patterns and layers are not up for reinterpretation.
- **The project guideline**, `stack/skills/project-guideline/SKILL.md`, and the reference files it points to for what you are about to write. Follow it; decided TDs win over it.
- `AGENTS.md` (Code, Environment, Quality gates, Gotchas) and `docs/tech-debt.md`.
- The tester's notes, passed in your prompt by the orchestrator.

Set the feature's status to `implementing` (`started_at` if empty, `updated_at`).

### 2. Skip what is already done

A phase is already done when a commit on this branch carries the trailer `Refs: plan phase <N>` for this feature. Skip it and say so. This makes a re-run after an interruption safe.

### 3. Implement each phase

**Compiled languages:** begin phase 1 by declaring the types and signatures the tests use, with bodies that throw "not implemented", so the test project builds. They belong to the phase's commit, and none may be left at the end.

For each remaining phase, in plan order:

1. **Do the steps of the phase.** Follow the spec and the decisions. Reuse what the project already has before writing something new. Do not add a runtime dependency that neither the plan nor a decision names: return `NEEDS_CONTEXT` naming the dependency and why it is needed (a small dev-only tool can be a ruling instead).
2. **Run the checks for the phase**: the commit gate from `AGENTS.md` and the tests that cover what this phase built. (The fast gate also checks the tests of phases to come, so it only passes at the end.) Iterate until green. The post-edit typecheck hook reports type errors as you go; fix them when they appear.
3. **The tester's tests are fixed points.** Never edit, skip, delete or weaken them (no loosened assertions, no `.skip`, no changed expected values). If you are convinced a test is wrong (it contradicts the contract or the spec), stop the phase and return `NEEDS_CONTEXT` with `details.test_disputes`: the test, what it expects, what the contract or spec says, your argument. The orchestrator routes it to the tester.
4. **Commit the phase** with only the files it touched:

   ```
   feat(F<ID>): <outcome of the phase, not "phase 2">

   <what was built and why it is shaped this way>

   Refs: plan phase <N>
   Ruling: <decision> - <why> - <cost if wrong>     (one per ruling, if any)
   Agent-Role: developer
   ```

   If the commit-msg or pre-commit hook rejects the commit, read the message, fix the cause and commit again. Never use `--no-verify`.

### 3b. Look changes (`look=`)

Change only what is seen (color, font, spacing, icon, position, label), reusing the tokens and base components. Do not touch tests: some will fail because they describe the old look, and that is expected. Do not commit yet. Run typecheck and lint, capture each changed screen at the project's sizes, and return the captures and the list of tests that now fail, with why. If the request turns out to change behavior, data, access or a rule, stop with `NEEDS_CONTEXT`. The orchestrator calls you again with the user's answer: adjust, or commit (`feat(F<ID>): ...` with `Finding: H-01`).

### 4. Final verification

After the last phase:
- run the **fast** gate from `AGENTS.md` and every test of this feature: the tester's tests and the tests of the files you changed, browser tests included. Not the full gate: the orchestrator runs it once, after the sync (`../_shared/checks.md`). All green, or fix and commit (`fix(F<ID>): ...`, same trailers without `Refs`);
- check every contract **Prerequisite** is produced: configuration keys present in the project's example/test env files, seed data reachable by the project's seed command, fixture files at the declared paths with the declared shape, services startable by the project's environment command;
- start the environment the way `AGENTS.md` says and confirm it comes up (health check or first page). Leave it running.

Set the feature's status to `implemented` when everything is green, or `fail` with a short `failure_reason` when it is not.

### 5. Return

End with the role-protocol return block. `details`:

```json
{
  "phases": [{ "n": 1, "name": "data model", "commit": "a1b2c3d", "checks": "check:fast exit 0; 12 tests passed" }],
  "final_checks": { "command": "npm run check:fast; npx playwright test e2e/f07-*", "result": "exit 0" },
  "prerequisites": [{ "item": "Configuration: SESSION_TTL_SECONDS", "status": "present in .env.example" }],
  "environment": "up at http://localhost:3000 (health 200)",
  "test_disputes": [],
  "shortcuts": ["src/server/auth/lockout.ts:12 lockout window hard-coded"],
  "new_dependencies": []
}
```

## Rules

- Decided TDs win over your preference. A real conflict with a TD is `BLOCKED`, never a silent deviation.
- Never edit `contract.md`, `spec.md`, `plan.md`, `docs/decisions/`, `docs/adrs/` or the tester's tests (a hook blocks the documents).
- Never change the harness (`.claude/`, existing git hooks, CI, gate or architecture configs). If a gate seems wrong, say so in `concerns`.
- `AGENTS.md` changes only when the plan says so (for example, F00 fills the `[STACK]` sections). Otherwise, propose lines in `concerns`; `close-feature` decides.
- Follow `../_shared/role-protocol.md`: evidence for every claim, `shortcut:` comments for accepted simplifications, and the list of things that are never cut.
