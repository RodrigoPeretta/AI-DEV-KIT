---
name: deliver
description: "Delivers a verified feature for review in a project that merges through pull requests (Remote: pr in AGENTS.md): records the human's verdict and writes the closing documents (debt, as built, decisions, ADRs, gotchas, conventions), re-tests the branch, pushes it and opens the pull request with the feature-merge text. After the pull request is merged, close-feature finishes. Use after the human check ('/deliver F07'), usually through /feature. Do NOT use in a project that merges locally (there close-feature does everything), or to finish after the merge (close-feature)."
---

# Deliver

In a project where features reach the integration branch through a pull request, finishing a feature has two moments with a wait between them: someone merges the pull request. This skill is the first moment; `close-feature` is the second.

Shared references: `../_shared/feature-state.md`, `../_shared/commit-format.md`, `../_shared/interaction-rules.md`, `../_shared/team.md`. The closing steps it runs: `../close-feature/SKILL.md`.

## Input

`F<ID>` (or inferred from the current branch).

## Preconditions

Stop and explain when:
- `AGENTS.md` does not say `Remote: pr`: "This project merges locally: run `/close-feature F<ID>`, which does everything." Do nothing else.
- a pull request for the feature branch is already open: show its link; nothing to deliver again. Already merged: point to `/close-feature F<ID>`.
- the preconditions of `close-feature` fail (status not `verified`, wrong branch or unrelated changes, no clean evaluation or no human-check file).

## Procedure

1. **Closing documents.** Run steps 1 to 7 of `close-feature` on the feature branch: the human verdict, technical debt, as built, rulings, ADRs, gotchas, conventions, and the commit `docs(F<ID>): close feature`. Something wrong in the human verdict stops here, as there. When the branch already has the `docs(F<ID>): close feature` commit and nothing was built after it (an earlier delivery stopped at step 2), skip to step 2.
2. **Re-test the branch.** Bring the local integration branch up to the remote (`node .claude/skills/feature/scripts/sync-integration.mjs <integration>`; exit 4 or 1: stop and ask). If it has commits the feature branch does not (`git merge-base --is-ancestor <integration> HEAD` fails), someone merged meanwhile: stop, and resume the cycle (`/feature F<ID>`), which merges it in and confirms the contract on the result. Otherwise, when CI was green on a commit of this branch and nothing but documents changed since (the panel of the journal says "CI green on <sha>"; `git diff --name-only <sha>` lists only `docs/` and root Markdown files, not `docs/rules.md`, `docs/plan.md` or `docs/architecture.md`), the branch is already tested: go on (`../_shared/checks.md`). If not, run the full gate (`node .claude/check.mjs`, which runs the project's gate too), which must say that it can be delivered. A failure stops the delivery: the feature stays `verified` and the cycle resumes.
3. **Push** the feature branch (`node .claude/skills/feature/scripts/team.mjs push`, or `git push -u origin HEAD` when the team is off).
4. **Open the pull request** into the integration branch with `gh pr create`: the title is the feature-merge subject of `commit-format.md`, the body is its text (summary, verified criteria, evidence, resolved findings, ADRs, risks, the `Human-check:` line). Write the body to a temporary file and pass it with `--body-file`. Without `gh`, give the user the link GitHub prints for the push and the body file.
5. **Report** in a few lines: the pull request link, that the CI of the pull request reuses the result of the same code when it already passed, and the next step: "After the merge, run `/close-feature F<ID>`." The status stays `verified` until then; `/status` reminds once the pull request is merged.

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- Never merge the pull request here, and never write `done`: both belong to `close-feature`, after the merge.
- Never force, never rewrite history, never `--no-verify`.
