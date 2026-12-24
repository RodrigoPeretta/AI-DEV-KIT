---
name: write-tests
description: "Tester role (TDD). Before any implementation, turns a feature's contract.md (and spec.md for structure) into automated tests that fail now for the right reason, checks they are red, makes them pass the lint and format gates, and commits them. Runs inside implement-and-evaluate before the developer; can be invoked directly ('/write-tests F02'). Do NOT use to implement the feature (implement-feature), to evaluate it (evaluator) or to fix failures (fix-runner)."
---

# Write Tests (tester)

The tester writes the tests **before** the developer writes the code, so the person building is not the only one checking. The contract stays the behavioral promise; this skill turns it into executable tests. The evaluator still exercises the contract end to end, independently of these tests.

Shared references: `../_shared/contract-format.md`, `../_shared/role-protocol.md`, `../_shared/commit-format.md`.

## Input

`F<ID>` (or the feature folder, a file in it, or the feature name). Optional: `only <surface>`; `add <item IDs>` (write tests only for those items, used by the orchestrator for test-only fixes); `look=<failing tests>` (the user approved a new look: adjust or remove only those tests, keep what they prove about behavior, add none for the look itself).

The feature folder must contain `spec.md`, `plan.md` and `contract.md`. If any is missing, stop with `BLOCKED: run spec-writer for F<ID> first`.

## Procedure

### 1. Load

- `contract.md`: items, Coverage table, Prerequisites, Gates.
- `spec.md`: testing strategy (levels, files, frameworks), components (module paths and exported names), data model, API shapes, error handling.
- Decisions in force for the feature, its dependencies and `project` (read the files in `docs/decisions/` whose `features` list names one of them; skip superseded TDs). The testing-strategy decision is the one that matters most: runner, end-to-end tool, how tests get a database.
- **The project guideline**, `stack/skills/project-guideline/SKILL.md`, and the reference files it points to for what you are about to write. Follow it; decided TDs win over it.
- `AGENTS.md` (Tests, Quality gates, Gotchas) `docs/conventions.md` and the existing test setup: config files, folders, the helpers and factories it names. Open tests of earlier features only to copy a pattern you need, not to survey them.

### 2. Test infrastructure (only if missing)

Test infrastructure belongs to F00 (Project base). If you are working on a product feature and there is no test runner, stop with `BLOCKED: test infrastructure missing; F00 should provide it`. In F00 itself, set it up exactly as the testing-strategy decision says, and commit it on its own (`test(F00): set up test infrastructure`).

### 3. Plan

For each contract item, choose the lowest test level that proves the behavior behind it:

| Surface | Test written here |
|---|---|
| `SVC` | Unit test of the service or use case |
| `API` | Integration test of the handler, with the project's test database strategy |
| `WRK`, `EVT` | Unit or integration test of the handler with a controlled trigger |
| `CLI` | Integration test that runs the command |
| `UI` | Component test if the project has that setup; otherwise "evaluator only" |
| `UI` with `notes: visual` | None in the repository: evaluator only, by screenshot. Contrast: a unit test over the theme's tokens |
| `E2E` | Automated end-to-end test only if the testing strategy asks for them in the repository; otherwise "evaluator only" |

**A browser test is the most expensive kind:** it runs again in every gate of every later feature. Write one for what breaks the use (a main flow, navigation, keyboard, content cut, data lost) and only when no lower level proves it; variations of the same behavior (each platform, each status, each color) go in one unit or component test with a table of cases. Never assert an exact color, pixel or measure in a browser test: the next change of taste would break it, and the fonts of another machine (CI) change every width. A layout test compares an element with its box (`scrollWidth <= clientWidth`, the element inside its parent's rectangle).

Also cover the spec's error-handling cases and the boundaries the items imply (empty, invalid, unauthorized, someone else's data). Name or comment each test with the item it proves (`covers API-TASKS-03`). **A test of a business rule starts its name with the rule's number** (`R14: ...`, `R14_...` in C#), as in `../_shared/rules-format.md`, and has the refused case, the accepted one and the exact limit. Keep the item → test list for the report.

### 4. Write

- Put files where the spec's testing strategy and the project's conventions say.
- Import from the module paths and names the spec declares, even though they do not exist yet. **Never write the implementation, stubs that return fake values, or empty modules to make imports resolve.** "Module not found" for a declared deliverable is the expected red. The typecheck hook will complain about those imports; do not silence it by writing production code.
- Test data comes from the project's factories or seeding convention and from the contract's Prerequisites (same handles). Test-only fixture files may be created here.
- **A test creates the data it depends on.** It never relies on what other tests, an earlier run or the dev seed left in the database: a test about a list's layout fills the page it looks at with its own rows, with the data that pushes the layout (longest values). Otherwise it passes or fails by the order the suite ran in.
- Assert observable behavior (responses, persisted state, rendered output, raised errors). Do not assert private internals or how many times the code under test called something. Mock only external services, as the testing strategy says.

### 5. Prove red, for the right reason

Run the new tests. They must fail. Read every failure:
- **Right reason:** an assertion fails, or a module/export that the spec declares as this feature's deliverable is not found.
- **Compiled languages:** the test project does not build until the declared types exist. That is the right reason when **every** compiler error is about a type or member the spec declares; read them all.
- **Wrong reason:** syntax error, broken setup, missing test dependency, typo in a path. Fix the test and run again (up to 3 attempts).
- **A test that passes now** proves nothing (or the behavior already exists). Rewrite or remove it, and say so.

### 6. Make the tests pass the form gates

Run the project's formatter and linter **on the test files you wrote** (the fast gate or its lint and format steps, from `AGENTS.md`). Fix every formatting or lint problem in your files. The developer may not touch your tests, so form problems left here would stop the cycle later. Type errors that come only from the not-yet-written modules are expected; anything else is yours to fix.

The commit gate checks production code only, so red tests can be committed. If it rejects yours just because the code does not exist yet, stop with `BLOCKED: the commit gate refuses red tests; fix it in the project base`. Do not ask for a scaffold.

### 7. Commit

Stage only test files, test-only fixtures and (in F00) test infrastructure. One commit, before any implementation:

```
test(F<ID>): add failing tests for <capabilities>

<what is covered; which items are evaluator only>

Agent-Role: tester
```

### 8. Return

End with the role-protocol return block. `details`:

```json
{
  "test_files": ["tests/integration/login.test.ts"],
  "cases": 24,
  "red_right_reason": 24,
  "removed_or_rewritten": 1,
  "traceability": { "API-LOGIN-01": ["tests/integration/login.test.ts::logs in with valid credentials"] },
  "evaluator_only": ["UI-LOGIN-03", "E2E-SIGNUP-01"],
  "notes_for_developer": "helpers created, test data, non-obvious expectations"
}
```

## Test disputes

When the developer believes one of your tests is wrong (it contradicts the contract or the spec), the orchestrator sends it back to you with the developer's argument. Read the contract and the spec, then either fix the test (and say why) or keep it (and say why). If the contract itself is ambiguous, return `NEEDS_CONTEXT` naming the item. The human decides from there.

## Rules

- Never write production code. Never make a test green by faking the thing under test.
- Test the contract and the spec's error handling, not extra behavior of your own (scope creep in tests is still scope creep).
- Never edit `contract.md`, `spec.md`, `plan.md`, `docs/decisions/` or `docs/adrs/`.
- An item that cannot be tested below the browser level is "evaluator only", not a meaningless test.
