---
name: feature
description: "Conducts one PRD feature from start to finish, pausing between stages: with no feature given, only shows where the project stands and suggests one (the user starts it with '/feature F<ID>'); with one, creates its branch, then research (only if a technical choice is open) → spec, plan and contract → tests first, implementation, evaluation and review with fixes → human check → close. Resumes a feature at the stage where it stopped and routes problems found in the human check back into the fix cycle. Use to work on a feature ('/feature', '/feature F02'). Do NOT use for project-level work (start-project) or to cut a version (release)."
---

# Feature (conductor)

One feature per session, in two sessions: one to specify, one to build and close. Everything the feature needs lives in its files (spec, contract, journal, reports), so the second starts clean. Every call re-reads the whole conversation, so a long session is the largest cost of a feature. The heavy work runs in role sub-agents.

Shared references: `../_shared/interaction-rules.md`, `../_shared/feature-state.md`, `../_shared/lane.md`, `../_shared/team.md`.

## Input

`F<ID>` or a feature name. With nothing, this skill does not start any feature: it shows the status and suggests (step 1).

## Procedure

### 1. Pick and check

Bring the integration branch up to the remote (step 2, first paragraph). Then show **one** view, by what the user typed, as the script prints it (never rewrite it as prose, never skip it, never summarize it as a list). **The user does not see tool output**: the terminal folds it inside the command. Running the script is not showing it: paste its whole output into your reply, unchanged, as the first thing in the message, and only then write your own lines.

| Typed | Run and show as is | Then |
|---|---|---|
| `/feature` | `status.mjs pick`: one sentence, then every feature in one table by situation | can start, yours in progress, at most one suggestion, the command; stop |
| `/feature F<ID>` | `status.mjs F<ID>`: that feature's card (who, branch, stage, depends on, frees) | the checks below, then its stage |

`/status` (the project overview for whoever follows it) is another skill: `/feature` never shows it. Scripts: `node .claude/skills/status/scripts/status.mjs`. Decide from `status.mjs --json`.

**With no input, stop after the table:** never pick the feature, because with more than one person (or one person with priorities of their own) the choice is the user's. Say in a short list which features can start now (ready ones; a feature claimed by someone else is not ready, `next` says `in progress by <login>`), which one of theirs is in progress (to resume), and at most one suggestion with the reason (it unblocks others, the user's own feature in progress first). End with the command to run: `/feature F<ID>`. Do not create a branch, claim or write anything. With an input, check that it can start: not an outline, no open questions due by its wave, dependencies `done`. If a dependency is not done, offer to work against a stub of it (`stubs` in `prd_progress.json`; the spec records the stub and what replaces it later) or to pick another feature.

Example, `/feature` with no input (the table is the script's output; the two lines after it are yours, in the language of the project's documents):

```
1 of 6 features done, 1 in progress, 3 ready to start and 1 waiting for others.

| | ID | Feature | Wave | Status |
|---|---|---|---|---|
| ✅ | F01 | Identity and access | 1 | done |
| 🔨 | F04 | School network | 2 | implementing · bia |
| 🟢 | F05 | Reports | 2 | ready to start |
| 🟢 | F07 | Item bank | 2 | ready to start |
| 🟢 | F12 | Public search | 2 | ready to start |
| ⏳ | F08 | Printed and online tests | 3 | waits for F04 and F07 |

Suggestion: F07, because it frees F08 together with F04, which is already under way.
To start: /feature F07
```

Wrong: a reply with only the list of what can start, without the table (the table stayed folded in the tool output). Wrong: "I'll start F07." or creating the branch, claiming it or writing the spec. With no input the turn ends at the command to run.

**Stack check.** If `stack.ok` in the same JSON is `false`, do not start: agents would write code without the guideline, or stop at every command. With `guideline: false`, offer to run the `guideline` skill now. Otherwise ask the user to run, from the project folder, and wait:

```
node <kit folder>/install.mjs . --stack-skills
git add .claude
git commit -m "chore(project): install stack skills"
```

**Someone else on it?** Run `node .claude/skills/feature/scripts/team.mjs claim F<ID> --branch f<id>-<slug>` before creating the branch. Exit 3: another person is building this feature; do not start, and ask as `team.md` says. Exit 0 with `team: off`: one person, go on.

**GitHub check.** With a GitHub remote, run `node .claude/skills/close-feature/scripts/ci-status.mjs <integration>`. A failed workflow is said before starting, with what it means (exit 4: GitHub did not start the jobs, an account matter, not the code: CI on the branch will not run until the account owner solves it); the user decides whether it is solved first. Recommend solving first when this feature depends on it (migrations, deploy).

### 1b. Lane

When the feature has no `lane` yet in `prd_progress.json`, choose it by `lane.md` before any stage. Read the feature in the PRD, the decisions in force and the code it will touch, and list the triggers found.
- **A trigger holds:** say in one line which ones and that the full lane is required; do not offer the light lane.
- **No trigger:** recommend the light lane with one line of why, and ask with `AskUserQuestion` (light recommended, full as the alternative).

Record the lane (`lane.md`, Recording). Pass `lane=light` to `spec-writer` and `implement-and-evaluate` when it applies. If a stage reports a trigger later, promote the feature (`lane.md`, Promotion) and continue in the full lane.

### 2. Branch

The feature's branch is `f<id>-<slug>` from the integration branch (lowercase id, slug from `prd_progress.json`).

**First bring the integration branch up to the remote:** `node .claude/skills/feature/scripts/sync-integration.mjs <integration>`. Someone else may have merged since the last pull, and a branch created from a stale copy misses their work (and `prd_progress.json` here would still show their feature as not done). Exit 4: the local integration branch has commits the remote does not; stop and ask (push them, or keep them out). Exit 1: say why in one line and ask whether to go on from the local copy. Run it before **Pick and check** reads `status`, so the dependencies are judged on the latest state.
- In a linked worktree (`git rev-parse --git-dir` differs from `--git-common-dir`): use it as it is.
- On the integration branch with a clean tree: create the branch (or switch to it if it exists).
- With a team, once on the branch: `node .claude/skills/feature/scripts/team.mjs push` (`team.md`, "At each stage"): the others see the feature at "writing spec".
- With uncommitted changes that are not this feature's, or on another feature's branch: stop and ask.

Record the branch in `prd_progress.json`.

### 3. Find the stage and run it

| Situation | Stage |
|---|---|
| Open technical choices for the feature (pending TDs for it, or the user or spec-writer names one) | `research F<ID>` |
| No `spec.md`, `plan.md`, `contract.md` | `spec-writer F<ID>` |
| Spec present, a dependency not done (`blockedBy` of the feature in `status.mjs --json` is not empty) | do not build: say which feature it waits for and who is building it, then offer to build against a stub of it (`stubs` in `prd_progress.json`, the stub in the spec) or to pick another feature. The spec, plan and contract stay on the branch; once the dependency is `done`, `/feature F<ID>` brings the branch up to the integration branch and builds |
| Spec present, status `pending`, `implementing`, `implemented` or `fail` | `implement-and-evaluate F<ID>` (it resumes from its journal) |
| `implement-and-evaluate` returned `aborted` with reason `scope: ...`, or `failure_reason` starts with `orchestrator aborted: scope` (new scope found in a sync) | `spec-writer F<ID> amend`, approval, then `implement-and-evaluate F<ID> from=2 items=<new items>` |
| Status `merge-blocked` | `implement-and-evaluate F<ID> from=6` after the user decides on the conflict |
| Status `verified` | human check, then `close-feature F<ID>`; with `Remote: pr` in `AGENTS.md`, `deliver F<ID>` (opens the pull request) |
| Status `verified`, its pull request merged | `close-feature F<ID>` |
| Status `done` | nothing to do: the card already says so |

To decide whether research is needed, look for pending TDs that list the feature and ask the user one question with `AskUserQuestion`: "Is there a technical choice still open for F<ID>?" Recommend "no" when the decisions in force and the architecture cover it.

After each stage: show what it produced, say what comes next and ask with `AskUserQuestion` whether to continue (`interaction-rules.md`, pause between stages).

**Approving the spec.** Show the approval message of `interaction-rules.md` (what will be built, the decisions that are the user's, what it touches, what was left out, the links with `spec.md` first) and only then ask, with `AskUserQuestion` (Approve / Adjust). An option of the question that changes the product is a decision: explain it in the message, not only in the dialog.

**New session after the spec** (full lane only; the light lane builds in the same session). Once the user approves the contract, commit the feature's documents on its branch and recommend building in a new session. Give the steps exactly, with the feature's ID:

1. `/clear` (or open a new session)
2. `/model sonnet` (optional, cheaper: this session only coordinates; the developer and the fixer stay on their own model. It also becomes the default for new sessions, so go back to the previous model before the next spec)
3. `/feature F<ID>` (the same command: it finds the approved contract and **continues with the build**, it does not start the feature over)

If the user prefers to go on here, go on.

**Pauses.** The conversation stays cached for about an hour; after a longer pause, the next message pays for all of it again. When the user is leaving for longer than that, or the session is already long at the human check, suggest coming back with `/clear` and `/feature F<ID>`: the stage is recovered from the files.

### 4. Human check

When the feature is `verified`, the app is running and the chat shows what needs human eyes (from `implement-and-evaluate`). Wait for the user.
- **Approved**: run `close-feature F<ID>`; with `Remote: pr`, run `deliver F<ID>`, and `close-feature F<ID>` after the pull request is merged.
- **Problems found**: write each one as a finding from the human (`H-01`: what was expected, what happened, where), mark each as `look` (changes only what is seen) or `behavior`, add them to the human-check file, and run `implement-and-evaluate F<ID>`: `from=5` with the behavior findings as blocking, `from=5b` with the look ones, which the user sees and approves **before** any test is redone. Then back to the human check.

### 5. End

After `deliver`: the pull request link, and that `/close-feature F<ID>` finishes once it is merged. After `close-feature`: show the `status.mjs pick` table (the one of `/feature`) and recommend opening a **new session** for the next feature, with the suggestion of step 1 (`/feature F<ID>`). If the user also wants a version, recommend a new session for `/release` too.

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- One feature per session and per branch.
- Interviews (research, spec) happen here in the main conversation; execution runs in role sub-agents through `implement-and-evaluate`.
- Never skip the human check, and never mark `done` outside `close-feature`.
