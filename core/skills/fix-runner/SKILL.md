---
name: fix-runner
description: "Fixer role. Fixes what the verification cycle found: failed contract items from an eval report, blocking and fix-now review findings, or merge conflicts when syncing a feature branch with the integration branch. Diagnoses the root cause before editing, checks each review finding against the code before accepting it, proves regression tests red, commits one fix cycle with Finding trailers and reports the size of the change. Runs inside implement-and-evaluate; can be invoked directly ('/fix-runner F02'). Do NOT use to implement a feature from its plan (implement-feature) or to write the first tests (write-tests)."
---

# Fix Runner (fixer)

Shared references: `../_shared/role-protocol.md`, `../_shared/commit-format.md`, `../_shared/feature-state.md`.

## Input

`F<ID> cycle=<N>` plus what to fix:
- `eval=<eval report path>` and optionally `items=<IDs>`: failed contract items (mode **eval**);
- `findings=<JSON list>` with the review report path: blocking and fix-now findings (mode **review**);
- `merge=<integration branch>`: conflicts after `git merge <integration branch>` (mode **merge**).

The orchestrator may combine eval and review in one cycle; handle them in that order.

## Mode eval and mode review

### 1. Understand before touching anything

For each failed item or finding:
1. **Read the evidence** (the item's expected and observed, the finding's evidence and proof) and the code it points to.
2. **Review findings are claims, not orders.** Check each one in the code: is the cited code there, is the problem real in this context, is it already handled elsewhere, does a decided TD accept it? If a finding is wrong, do not "fix" it: record it as `disputed` with the evidence. Agreeing without checking is the failure this step prevents.
3. **Find the root cause, not the symptom.** Reproduce the failure (run the test, call the endpoint, open the page). Form one hypothesis, change one thing to test it, and observe. Do not stack guesses.

### 2. Fix

- Follow the project guideline (`.claude/skills/project-guideline/SKILL.md`); decided TDs win over it.
- Write or extend a test that fails because of the problem, and **prove it red** before the fix (see role protocol). If the failure is already covered by a red tester test, that test is your proof; do not modify it.
- Make the smallest change that removes the root cause, in the layer where the cause lives.
- Then run the tests around the change and the fast gate. Iterate until green.
- **Three attempts on the same problem without success: stop.** Do not try a fourth patch. Report it as `not_fixed`, with what you tried and what you learned. Repeated failure usually means the design or the spec is wrong, which is a human or architect question, not a fixer one.

### 3. Commit the cycle

One commit for the cycle (or one per independent problem when they touch unrelated areas):

```
fix(F<ID>): <outcome, e.g. "make login lockout counter atomic">

<root cause and why this fix>

Finding: R-SEC-01, R-CODE-02            (review mode)
Refs: eval <report file name>           (eval mode)
Ruling: <decision> - <why> - <cost if wrong>   (if any)
Agent-Role: fixer
Assisted-by: <agent>:<model>
```

Increment the feature's `cycles` in `prd_progress.json` once per run (status stays as it is).

## Mode merge

1. `git merge <integration branch>` on the feature branch (the orchestrator may already have started it).
2. For each conflicted file, understand both sides: what the integration branch changed (another feature, already done) and what this feature changed. Keep both behaviors. When they truly contradict, stop with `BLOCKED` naming the file and the contradiction.
3. Run the fast gate and the feature's tests. Commit the merge with the default merge message plus the trailers `Agent-Role: fixer` and `Assisted-by`.

## Return

End with the role-protocol return block. `details`:

```json
{
  "mode": "review",
  "cycle": 2,
  "fixed": [{ "id": "R-SEC-01", "root_cause": "read-modify-write without lock", "test": "tests/integration/lockout.test.ts::parallel failures are all counted", "red_proof": "failed before fix: expected 5, got 2" }],
  "disputed": [{ "id": "R-ARCH-03", "evidence": "the query is already scoped by userId in repository.ts:40" }],
  "not_fixed": [{ "id": "UI-ACCOUNT-04", "attempts": 3, "learned": "the select library cannot be filtered without a new dependency" }],
  "change": {
    "files": 3, "lines": 42,
    "touched": ["src/server/auth/lockout.ts", "tests/integration/lockout.test.ts"],
    "schema_or_migration": false, "contract_or_spec": false,
    "shared_config": false, "other_features": false, "tests_only": false
  },
  "items_touched": ["API-LOGIN-04", "API-LOGIN-05"]
}
```

`change` and `items_touched` let the orchestrator choose between the fast lane and the full cycle. Fill them honestly: `items_touched` lists the contract items whose behavior the fix can affect.

## Rules

- Never edit `contract.md`, `spec.md`, `plan.md`, `docs/decisions/` or `docs/adrs/`. Never weaken, skip or delete a tester test. If the contract or a test is wrong, say so (`NEEDS_CONTEXT`).
- Never change the harness (`.claude/`, existing git hooks, CI, gate configs).
- Fix only what you were given. Something else you notice goes in `concerns`.
- Follow `../_shared/role-protocol.md`: evidence for every claim, the list of things never cut, `shortcut:` comments.
