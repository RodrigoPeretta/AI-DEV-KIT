---
name: close-feature
description: "Closes a verified PRD feature. In a project that merges locally, after the human check: records the human's verdict, settles the feature's technical debt, writes the as-built notes, turns significant implementation rulings into TDs, promotes the feature's ADRs, proposes AGENTS.md gotchas with a recommendation for each, merges into the integration branch with the tests re-run on the merge result, marks the feature done and restarts the environment on the integration branch. In a project that merges through pull requests (Remote: pr), deliver does the first part and opens the pull request; this skill runs after the merge: updates the integration branch, marks the feature done, cleans the branch and releases the claim. Use after the human check ('/close-feature F02'), or after the pull request was merged. Do NOT use before the human check, to open the pull request (deliver), or to cut a version (release)."
---

# Close Feature

With `Remote: pr` in `AGENTS.md`, only the section **After the pull request is merged** applies; steps 1 to 7 are run by `deliver`.

Shared references: `../_shared/feature-state.md`, `../_shared/commit-format.md`, `../_shared/interaction-rules.md`, `../_shared/decision-format.md`, `../_shared/team.md`.

## Input

`F<ID>` (or inferred from the current branch).

## Preconditions

Stop and explain when:
- the feature's status is not `verified` (show the status and the way forward);
- the current branch is not the feature's branch, or the working tree has unrelated changes;
- the last full evaluation report is not `clean` (light lane, `../_shared/lane.md`: the journal shows no green full gate and kit check after the last change, or the last review is not clean), or there is no `human-check-*.md`.

With `Remote: pr` only the first applies, plus an approved human-check file; the current branch can be any.

## Procedure

### 1. Human verdict

Show the essentials of the human-check file in a visible message (what to look at, deviations, coverage gaps, disputed findings) and ask in the chat: **approved**, or what is wrong.

Something wrong: record it in the human-check file under "Issues found", and stop. The fix goes back through the feature cycle (`/feature F<ID>` resumes with the issues as findings from the human). A human-found defect that the evaluator passed means the contract missed it: say which requirement should get an item.

Approved: record "Approved by <name> on <date>" in the file.

### 2. Technical debt

List this feature's entries in `docs/tech-debt.md` with a recommendation for each: `accepted` (with why), `scheduled (F<ID>)` (a later feature that will handle it), or `fix now` (back to the cycle; the close stops). The user confirms; update the Status column.

### 3. As built

In `docs/rules.md`, each rule of this feature says where it lives (the file between the parentheses), as built.

Append `## As built` to the feature's `spec.md`: what changed between plan and code, from the fix commits, the `Ruling:` trailers (`git log <base>..HEAD`), the debt entries and the human check. Short, factual, one line per change.

### 4. Rulings → decisions

Collect the `Ruling:` trailers of the feature. Recommend which deserve a TD (they affect other features or are hard to reverse) and which stay as rulings. For the chosen ones, add decided TDs to the feature's decision file (`decision-format.md`), with ADR candidate assessed; generate ADRs for the candidates.

### 5. ADRs

For each ADR of this feature with status `Proposed`, invoke `adr-generate promote ADR-NNNN` with what the implementation confirmed. If the implementation contradicted the decision, do not promote: tell the user a supersede is needed (`/decide`). Then run `adr-link` for the ADRs touched.

### 6. Gotchas for AGENTS.md

From what actually went wrong in this feature (journal investigations, fixer root causes, discrepancies, human-check issues), propose new lines for `AGENTS.md`. Only difficulties that happened and will happen again; no preventive advice.

First a **visible message** that explains the step ("`AGENTS.md` grows only from observed errors; each line below prevents a repeat of something that happened in F<ID>") and lists each line with: the line, what happened, the target section (Gotchas, Code, Environment, Tests) and your recommendation. Then an `AskUserQuestion` (multi-select) whose options are the lines, the recommended ones labeled "(Recommended)". Add the chosen lines to their sections. A line that is a coding rule goes to the project guideline instead (`stack/skills/project-guideline/`), with its enforcer (`../_shared/checks.md`). Roles read it from there, so nothing is reinstalled.

### 6b. Conventions

List the conventions this feature created that later features must reuse instead of reinventing: test helpers and factories, fixtures and seed data, how a kind of data is stored, a new environment variable pattern. Add each, one line with the file where it lives, to `docs/conventions.md` (create it with a short header if missing). This file, not the earlier specs, is what `spec-writer` and the tester read for conventions, so the cost of a spec stays flat as features pile up. Nothing to add: say so in one line.

### 7. Commit the closing documents

First record the feature's token usage on this machine: `node .claude/skills/kanban/scripts/usage.mjs F<ID> --write` (writes or updates `docs/F<ID>-*/usage.json`, keeping the other people's entries; it says so and writes nothing when this machine has no transcript for the branch). Then, on the feature branch: `docs(F<ID>): close feature` (`Agent-Role: orchestrator`) with the human-check file, debt, as built, decisions, ADRs, `AGENTS.md`, `docs/conventions.md` and `usage.json`.

### 8. Merge, re-test, done

1. Integration branch from `prd_progress.json` (`develop` or `main`). If the feature lives in a linked worktree, run the merge in the main worktree (`git -C <main worktree path>`).
2. `git switch <integration>`, `node .claude/skills/feature/scripts/sync-integration.mjs <integration>` (merge into the remote's latest, so the push does not fail or merge twice; exit 4 or 1: stop and ask), then `git merge --no-ff --no-commit <feature branch>`.
3. **Re-test the merge result** before committing it: the full gate (`node .claude/check.mjs`, which runs the project's gate too), which must say that it can be delivered (business rules included). When the merge result has the same code as a commit of the branch that already passed (the integration branch had nothing new; `../_shared/checks.md`), that result stands: skip the run. If it fails, `git merge --abort`, leave the feature `verified`, and report the failure (it usually means the integration branch moved; resume the feature cycle to sync).
4. With the merge still uncommitted, update the feature in `prd_progress.json`: `status: done`, `completed_at`, `updated_at`. Regenerate `docs/ROADMAP.md` (`status --write-roadmap`) if the project keeps it.
5. Commit the merge with the feature-merge message from `commit-format.md` (summary, verified criteria, evidence, resolved findings, ADRs, risks, `Human-check:` trailer, `Agent-Role: orchestrator`).
6. **Branch cleanup, without asking.** The feature is merged and closed: its branch has no more use. Run `node .claude/skills/close-feature/scripts/branch-cleanup.mjs <feature branch> <integration>` and report its lines. It deletes the local branch (`git branch -d`) and, when the branch was pushed, the remote one, but only when everything the branch has is already in the integration branch (or its pull request is merged with that same last commit). It never touches `main`, `master`, `develop` or the integration branch. When it keeps a branch, it says why (a commit that is not merged): show that to the user and ask; this is the only case that asks. A cleanup the tool refuses goes in the final command block (step 9). For a linked worktree, offer to remove it when it is clean.
7. **Release the claim**: `node .claude/skills/feature/scripts/team.mjs release F<ID> --comment "<merge commit or pull request>"` (`../_shared/team.md`; prints `team: off` and does nothing for one person).

### After the pull request is merged (`Remote: pr`)

1. Find the feature's pull request: `gh pr list --head <feature branch> --state all --json number,state,mergeCommit,url`.
   - None: "Nothing was delivered yet: run `/deliver F<ID>`." Stop.
   - Open: "Pull request #N is not merged yet: <url>." Stop. Never merge it here.
   - Closed without merging: say so and ask what the user wants; stop.
2. Merged: `git switch <integration>` (from a clean tree; unrelated changes stop and ask) and `node .claude/skills/feature/scripts/sync-integration.mjs <integration>`, so the merge is in the local copy.
3. Update the feature in `prd_progress.json` (`status: done`, `completed_at`, `updated_at`), regenerate `docs/ROADMAP.md` if the project keeps it, commit `docs(F<ID>): mark F<ID> done` (`Agent-Role: orchestrator`) and push the integration branch.
4. Items 6 and 7 of step 8 (branch cleanup and claim, with the pull request link), then steps 8b and 9, with the pull request's merge commit.

### 8b. What runs on GitHub

Skip when the project has no GitHub remote. A merge is not finished while a workflow is red: a migration or a deploy that fails in silence leaves the published app behind the code.

1. When the integration branch was pushed (or the pull request merged), run `node .claude/skills/close-feature/scripts/ci-status.mjs <integration> --sha=<merge commit> --wait`. Not pushed yet: run it without `--sha` and `--wait`, and say that the result of this merge comes only after the push.
2. **It looks at every workflow, not only the tests**, and at the last run of each, because some run only when certain files change.
3. **Something failed:** read the log (`gh run view <id> --log-failed`), say in plain words what failed, since when, and what it means for the published app. A code problem goes to `fix-runner`; a missing secret or account goes to the user as a step with the exact name and page. Never report the feature as finished without this line, and record it in `docs/tech-debt.md` if the user leaves it for later.
4. **The published app answers:** with a public address in `AGENTS.md`, open its health URL after the deploy of this merge. An error there is treated like a failed workflow.
5. Could not check (`gh` missing or not logged in): say so; do not assume it passed. Exit 4 (GitHub did not start the jobs): not a code problem; say it with the script's line, as a step for the account owner, and do not send it to `fix-runner`.

### 9. Environment and next step

Restart the environment on the integration branch (the project's stop, reset and start commands), so the running app matches what was merged. Show the status table (`status` skill). If anything must still be run by the user (refused cleanup, a credential step), give it as **one block** with the folder and why (`interaction-rules.md`, Commands the user must run); housekeeping that changes nothing (old backup refs, scratch branches of the evaluator) you do yourself or leave alone, never hand it over. Recommend a **new session** for the next feature, and `/release` when the user wants a version.

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- Only this skill writes `done`, and only after an approved human check and a green re-test of the merge result (with a pull request: after it was merged).
- Never force, never rewrite history, never `--no-verify`.
- Discarding a feature branch without merging needs the user to type the branch name to confirm.
