---
name: implement-and-evaluate
description: "Orchestrator of a feature's build cycle. Prepares the feature branch, runs the tester (tests first), the developer, then the evaluator and the code review in parallel, routes failures and findings to the fixer in cycles proportional to the size of each fix, syncs with the integration branch, confirms the contract once more, records technical debt and leaves the app running with a human-check script. Ends at 'verified'; never merges and never marks done. Use after spec-writer for a feature ('/implement-and-evaluate F02'), usually through /feature. Do NOT use to write the spec (spec-writer) or to close the feature (close-feature)."
---

# Implement and Evaluate (orchestrator)

This skill runs in the **main conversation** and dispatches role agents as sub-agents. It does not write product code or tests itself.

Shared references: `../_shared/role-protocol.md`, `../_shared/feature-state.md`, `../_shared/commit-format.md`, `../_shared/team.md`. Journal format: `reference/journal-template.md`. Review procedure and severity policy: the `review-feature` skill and `../review-feature/reference/finding-schema.md`.

## Input

`F<ID>` (or folder, file or feature name; if absent, infer it from the current branch or the most recent spec). Options: `lane=light` (`../_shared/lane.md`; read it from `prd_progress.json` when not given), `max-cycles=<N>` (default 3, light 2), `from=<step>` (resume), `items=<IDs>` (with `from=2`: the tester and the developer build only these contract items, added by `spec-writer amend`; the evaluation is still the whole contract), `human-findings=<list>` (problems found in the human check, `H-01`...: with `from=5` they enter the fix cycle as blocking findings, and the re-verification uses the full lane, or `scope=full` when the fixer cannot name the items touched).

## Visibility (applies to every step)

- Announce each step in the chat with one line when it starts and one line with its result when it ends ("Tester: 61 tests written, red for the right reason (c731975)").
- Rewrite the journal's status panel at every step change. Steps go through `node .claude/skills/implement-and-evaluate/scripts/journal.mjs`: `start <journal> "<step>"` when one begins, `end <journal> "<step>" "<role>" "<result>" --tokens=<k> --waited=<minutes>` when it ends. The script writes the row and its time, so every feature's journal reads the same and `/status F<ID>` can show it; `--waited` keeps time spent waiting for the human (questions, permission prompts, a pause) apart from the work. Never write a step row by hand.
- Every file name with `<ts>` (journal, reports, captures, human check) takes it from `journal.mjs ts`.
- After each step that committed, run `node .claude/skills/feature/scripts/team.mjs push` (`../_shared/team.md`, "At each stage"), so the others see the stage. It does nothing with the team off; a failed push does not stop the step.
- Give every sub-agent a descriptive name: `Tester F01 — failing tests`, `Review F01 — security`, `Fixer F01 cycle 2 — R-SEC-02, R-CODE-02`.
- Any investigation you open (a probe, a background command, a hypothesis you check) goes in the journal's Investigations table and must be closed there. Shell probes always run with a timeout; kill what they started.

## Dispatching roles

Use the role agents by `subagent_type`: `tester`, `developer`, `evaluator`, `reviewer`, `fixer`. They carry their skill, tools and write rules. If a role agent is not available, use `general-purpose` with the same prompt **and record the fallback in the journal and the final summary**, because the role's write guard is then not active.

Prompt shape for every role:

```
Invoke the `<skill>` skill for F<ID> <options>.
Context from the orchestrator: <only what the role needs: tester notes, failed items, findings JSON, base sha>.
End with the role-protocol return block.
```

After each role returns, **check the work, not the summary** (`../_shared/role-protocol.md`): the listed commits exist with the right `Agent-Role`, the diff touches only what the role may write, and green claims are re-run before moving on. Record mismatches and re-dispatch once with the discrepancy, or stop.

## Steps

### 1. Preflight

1. Resolve the feature folder (`spec.md`, `plan.md`, `contract.md` required) and the integration branch (`integration_branch` in `prd_progress.json`, else the `Integration` line of `AGENTS.md`, else `main`).
   **Dependencies.** Every feature in `depends_on` is `done` in the integration branch's `prd_progress.json`, except those in `stubs`. If one is not, or the spec or the plan says the build waits for a feature that is not `done`, stop before any branch work and return `aborted` with reason `waiting: F<other>`; in the second case, also add it to `depends_on` (the spec-writer missed it), so `status` shows the feature waiting.
2. **Branch.** If you are in a linked worktree (`git rev-parse --git-dir` differs from `--git-common-dir`), stay where you are. Otherwise:
   - on the integration branch: create `f<id>-<slug>` from it (or switch to it if it exists) and commit the feature's pending documents (spec, plan, contract, new decisions) as `docs(F<ID>): add spec, plan and contract` (`Agent-Role: orchestrator`);
   - on this feature's branch: continue;
   - on another feature's branch, or with uncommitted changes unrelated to this feature: stop and ask the user.
   Record the branch in `prd_progress.json` (`branch`).
3. **Lock.** Create `<feature-folder>/.orchestrate.lock` with the run id. If one exists, ask whether a previous run is still active before removing it.
4. **Baseline.** Start the environment with the project's command, so it points at this branch's database, and run the fast gate (in F00, skip what does not exist yet). If it is red before any work, stop: the branch is already broken, and fixing it is not this feature's job.
5. Create the journal: `node .claude/skills/implement-and-evaluate/scripts/journal.mjs new <feature-folder> "F<ID> <name>"` (in the documents language of `AGENTS.md`).

### 2. Tests first (tester)

Dispatch `tester`. Check: a `test(F<ID>)` commit with `Agent-Role: tester`; only test paths touched; red for the right reason in the evidence; form gates clean on the test files. Keep the tester's commit sha and `notes_for_developer`.

### 3. Implementation (developer)

Dispatch `developer` with the tester's notes. Then:
- **Test disputes** (`NEEDS_CONTEXT` with `test_disputes`): send them to the tester. If the tester changes the test, resume the developer. If the tester keeps it and the developer still disagrees, show both arguments to the user in a visible message and let the user decide.
- Check: no file from the tester's commit was modified (`git diff <tester sha>..HEAD -- <tester files>` is empty), phases committed, environment up. Run the fast gate yourself (the developer ran the feature's tests). The full gate runs once, in step 3b, on the code that is evaluated.

### 3b. Sync before verifying

Evaluate once, on the code that will be merged: bring in what others merged **before** the evaluation, not after it. Otherwise a sync at the end changes the product and the whole contract is evaluated twice.

1. Run `node .claude/skills/feature/scripts/sync-integration.mjs <integration>`: the integration branch to merge is the remote's latest (exit 4 or 1: report and ask; never merge a stale copy silently).
2. If the integration branch has commits the feature branch does not, merge it into the feature branch (`git merge --no-edit <integration>`). Conflicts go to `fixer` (`merge=<integration>`). Conflicts the fixer cannot resolve: set `merge-blocked` and stop.
3. Look at **what the sync brought** (below).
4. Run the full gate, once, on the result: `node .claude/check.mjs`, which runs the project's gate and the kit check together (`../_shared/checks.md`). Its sha is the **gate sha**. Red: back to the developer (what a merge broke is part of the implementation, not a fix cycle).

Nothing new on the integration branch: skip points 2 and 3 and run point 4.

**What the sync brought.** A feature that another person merged meanwhile may change the plan: something this feature was told to leave for later can now be wired, or the PRD moved a criterion.
- **Merge work** stays here: conflicts, and the adaptations the existing contract items need to keep working on the merged code.
- **New scope** does not: wiring what another feature left for later, a criterion that moves into this feature, or a part handed to another one. The fixer and the developer do not build it inside the sync, where it would hide as "merge" time and skip the tests first. Record it in the journal, stop and return `aborted` with reason `scope: <what>`. The conductor runs `spec-writer F<ID> amend` (new requirements and contract items, the PRD change, and the notice of `team.md`, with `--supersedes` when it undoes an open notice), the user approves, and the run resumes with `from=2 items=<new items>`: built as normal development, tests first.

### 4. Verify (evaluator and review, in parallel)

In **one message**, dispatch the evaluator (`scope=full gate-ok=<gate sha>`) and the reviewers (follow `review-feature` orchestrate mode for choice, fan-out and skeptics). Write the review report. Then build one list:
- **contract failures** (failed items);
- **blocking** and **fix-now** findings;
- **debt** findings (kept for step 8);
- **coverage gaps**, manual and interpreted items (kept for step 8).

Nothing to fix: go to step 6. Otherwise, if the evaluator already wrote `verified`, set the status back to `implemented`: an interrupted run must not look ready for the human check.

**Light lane.** No evaluator run. The full gate already passed on the gate sha in step 3b (`check.mjs` said the work can be delivered); dispatch the review (`review-feature` orchestrate mode). Nothing left to fix: set `verified` yourself in `prd_progress.json` and go to step 6.

**Trigger found (light lane).** If the developer, the fixer or the review reports a trigger of `lane.md` (a migration, a new dependency, an external call, a change to access), stop the run, record it in the journal and return `aborted` with reason `promote`: the conductor promotes the feature, `spec-writer promote` completes the documents, and the run resumes in the full lane.

### 5. Fix cycles (proportional)

Repeat while there is something to fix, up to `max-cycles`:

1. **Fix.** Dispatch `fixer` with the contract failures and the blocking and fix-now findings of this round. Check its work. `disputed` findings go to the human-check list (they are not re-sent). `not_fixed` after three attempts stops the loop: report it as a design question.
2. **Choose the lane** from the fixer's `change` block, checked against `git diff --stat` (the stricter reading wins):

   | Lane | When | Re-verification |
   |---|---|---|
   | **test-only** | `tests_only` | Fast gate and the new tests. No evaluator, no review. |
   | **fast** | ≤ 5 files and ≤ 150 lines, no schema or migration, no contract or spec, no shared config, no other feature touched | Fast gate; evaluator `scope=items:<items_touched + previously failed>`; review `scope=fix-diff` with one reviewer: `security` when it fixes security findings, `general` otherwise. In parallel. |
   | **full** | anything else | Fast gate and the tests of the changed files; evaluator `scope=items:<items_touched + previously failed>`; review `scope=fix-diff` with `general`, plus `security` when the fix diff touches a trigger. In parallel. The full gate (CI, step 7) and the whole contract (step 7b) run again at the end. |

   **Light lane:** every re-verification is the fast gate, the tests of the changed files and the review of the fix diff; the evaluator does not run. The full gate and the kit check run in CI (step 7).
3. **Stopping rules.** In re-reviews, only findings in the fix diff and at least MEDIUM enter the next cycle; the rest is debt. If two consecutive cycles fail on the same items or findings with no progress, stop as `stuck`. When cycles run out, stop as `exhausted`.

### 5b. Look changes from the human check

For a finding of the human that changes **only what is seen** (color, font, spacing, icon, position, label) and no behavior, data, access or business rule. The user sees it before anyone pays for tests:

1. Set the status back to `implemented`. Dispatch `developer` with `look=<H-list>`: it changes the screens, does not touch tests and does not commit.
2. **Show the user**: the captures at each size (or the address of the running app) and what changed, and ask with `AskUserQuestion`: approved, or adjust. Repeat until approved; these rounds do not count as fix cycles.
3. Approved: the developer commits. Update the sentences of spec, contract and decisions that describe the old look (`docs(F<ID>): ...`), and only those.
4. **Tester, only for what broke**: dispatch `tester` with the failing tests and the approved look. It adjusts or removes those tests and adds none for the look itself, except contrast.
5. Fast gate and the tests of the changed screens, review with `scope=fix-diff` (`general`) and evaluator with `scope=items:<items of the changed screens>`, in parallel. Clean: set `verified` again and go to step 6; the earlier full evaluation stands, so step 7b does not repeat it for a look change. Not clean: step 5.

A finding that mixes look and behavior is split: the behavior goes through step 5 as always. In doubt, it is behavior.

### 6. Sync with the integration branch, once more

Usually there is nothing new since step 3b. Run the sync of step 3b again; if the integration branch moved, merge it the same way (conflicts, what the sync brought) and step 7b confirms the contract on the result. Never merge the feature into the integration branch; that is `close-feature`'s job, after the human check.

### 7. CI on the branch

The full gate of the final state runs here, once, on a clean runner (other system, other fonts, a new database): what fails only there used to show up after the human check, when the pull request ran. It runs even when nothing changed since step 3b. Push the branch (`team.mjs push`, or `git push -u origin <branch>` with the team off) and run `node .claude/skills/close-feature/scripts/ci-status.mjs <branch> --wait --sha=<HEAD>`:
- **0**: write "CI green on <sha>" in the panel. That sha is the gate sha of step 7b.
- **1**: read the failing job (`gh run view <run id> --log-failed`, the last lines) set the status back to `implemented` and go back to step 5 with it as a contract failure (`CI-<workflow>`); it counts as a cycle, full lane, and this step runs again after it. A failure inside `.claude/` (the kit check, a hook) is the human's: stop as `aborted` with reason `harness` and show the lines. A failure in the CI configuration is fixed by the fixer like code.
- **4** (GitHub did not start the jobs: billing, spending limit or runners): nothing in the code failed, so no fix cycle. Show the script's line, keep the status, and stop as `aborted` with reason `ci-not-started`; the run resumes from this step once the account owner solved it.
- **2, still running** after the wait: run it again, once; then report it and stop as `aborted` with reason `ci-slow`.
- **2 with "no run yet"** (no workflow runs on feature branches) or **3** (no remote or no `gh`): say once "CI does not run on this branch: what fails only there will show in the pull request (project-base checklist, item 18)", run the full gate locally (`node .claude/check.mjs`) on HEAD and use its sha.

**Light lane:** the same; green keeps `verified` (the CI run is the full gate and the kit check).

### 7b. Confirm the contract once

- **Product code changed** since the last clean full evaluation (a fix, or a sync in step 6 that brought something; not the sync of step 3b, which ran before it, nor a look change verified in step 5b): run the evaluator once with `scope=full gate-ok=<gate sha of step 7>`, no review. It must come back `clean`; otherwise return to step 5 (it counts as a cycle).
- **Only tests changed**, or **light lane**: the green gate of step 7 is the confirmation; set `verified` again.
- **Nothing changed:** go on.

### 8. Debt, environment and human check

1. **Debt.** Append to `docs/tech-debt.md` every debt finding and every `shortcut:` comment added by this feature (`git diff <base>...HEAD` lines containing `shortcut:`). Commit as `docs(F<ID>): record technical debt` (`Agent-Role: orchestrator`).
2. **Environment.** Make sure the app is running with this branch's code and data (the project's start and reset commands from `AGENTS.md`), and check its health URL or first page.
3. **Human-check script.** Write `human-check-<ts>.md` with: how to open the app (URL, test user); what only a human can judge (manual items, visual and UX points with the links to the evaluator's captures, interpreted items); deviations from the spec; coverage gaps; disputed findings; debt recorded; a short regression list of the main flows. Never ask the human to run `check.mjs --accept` for new rules or a new check (`../_shared/checks.md`): new rules go in the script as a list to read, with their numbers. Commit it with the debt file or on its own.
4. **What the chat shows** depends on `Human check` in `AGENTS.md`:
   - `essential` (default): URL and test user, then only what needs human eyes (manual items, deviations, coverage gaps, disputed findings), with the file path for the full script;
   - `complete`: the full script.
5. Remove the lock.

## Final status

| Orchestrator status | `prd_progress.json` |
|---|---|
| `success` | `verified` (written by the clean evaluator run, or restored in step 7b) |
| `exhausted`, `stuck` with contract failures | `fail` (from the evaluator), `failure_reason` prefixed with the orchestrator's reason |
| `exhausted`, `stuck` with only review findings left | the orchestrator sets `fail`: `verified` must not survive an unresolved blocking finding |
| `merge-blocked` | `merge-blocked` |
| `aborted` | unchanged status, `failure_reason` "orchestrator aborted: <reason>" |

## Final summary (chat)

1. One line: feature, status, branch.
2. The steps table from the journal (role, result, time, tokens).
3. Fallbacks to `general-purpose`, discrepancies found, investigations and how each ended.
4. The human check (as in step 8.4).
5. Next step: "Check the app, then run `/close-feature F<ID>`" (`/deliver F<ID>` with `Remote: pr` in `AGENTS.md`), or the blocking reason.

## Rules

- Never write product code or tests yourself; dispatch the role that owns the change.
- Never merge into the integration branch and never set `done`.
- Never use `--no-verify`, never rewrite history.
- One feature per run and per branch.
- Decided TDs are constraints for every role. A role reporting a conflict with a TD stops the run for the user (`/decide`).
