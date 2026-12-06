---
name: feature
description: "Conducts one PRD feature from start to finish in a single session, pausing between stages: picks the feature (the next ready one if none is given), creates its branch, then research (only if a technical choice is open) → spec, plan and contract → tests first, implementation, evaluation and review with fixes → human check → close. Resumes a feature at the stage where it stopped and routes problems found in the human check back into the fix cycle. Use to work on a feature ('/feature', '/feature F02'). Do NOT use for project-level work (start-project) or to cut a version (release)."
---

# Feature (conductor)

One session per feature: everything this feature needs lives in its files (spec, contract, journal, reports), so a fresh session starts clean and the context stays small. The heavy work runs in role sub-agents.

Shared references: `../_shared/interaction-rules.md`, `../_shared/feature-state.md`.

## Input

`F<ID>`, a feature name, or nothing (the first feature `status` reports as ready, or the feature in progress).

## Procedure

### 1. Pick and check

Run `node .claude/skills/status/scripts/status.mjs --json`. With no input, take the feature in progress if there is one, otherwise the first ready one, and say which. With an input, check that it can start: not an outline, no open questions due by its wave, dependencies `done`. If a dependency is not done, offer to work against a stub of it (the spec records the stub and what replaces it later) or to pick another feature.

**Stack check.** If `stack.ok` in the same JSON is `false`, do not start: agents would write code without the project's guideline. With `guideline: false`, offer to run the `guideline` skill now. Otherwise ask the user to run, from the project folder, and wait:

```
node <kit folder>/install.mjs . --stack-skills
git add .claude
git commit -m "chore(project): install stack skills"
```

### 2. Branch

The feature's branch is `f<id>-<slug>` from the integration branch (lowercase id, slug from `prd_progress.json`).
- In a linked worktree (`git rev-parse --git-dir` differs from `--git-common-dir`): use it as it is.
- On the integration branch with a clean tree: create the branch (or switch to it if it exists).
- With uncommitted changes that are not this feature's, or on another feature's branch: stop and ask.

Record the branch in `prd_progress.json`.

### 3. Find the stage and run it

| Situation | Stage |
|---|---|
| Open technical choices for the feature (pending TDs for it, or the user or spec-writer names one) | `research F<ID>` |
| No `spec.md`, `plan.md`, `contract.md` | `spec-writer F<ID>` |
| Spec present, status `pending`, `implementing`, `implemented` or `fail` | `implement-and-evaluate F<ID>` (it resumes from its journal) |
| Status `merge-blocked` | `implement-and-evaluate F<ID> from=6` after the user decides on the conflict |
| Status `verified` | human check, then `close-feature F<ID>` |
| Status `done` | nothing to do; show `status` |

To decide whether research is needed, look for pending TDs that list the feature and ask the user one question: "Is there a technical choice still open for F<ID>?" Recommend "no" when the decisions in force and the architecture cover it.

After each stage: show what it produced, say what comes next and ask whether to continue (`interaction-rules.md`, pause between stages).

### 4. Human check

When the feature is `verified`, the app is running and the chat shows what needs human eyes (from `implement-and-evaluate`). Wait for the user.
- **Approved**: run `close-feature F<ID>`.
- **Problems found**: write each one as a finding from the human (`H-01`: what was expected, what happened, where), add them to the human-check file, and run `implement-and-evaluate F<ID> from=5` with those findings as blocking. Then back to the human check.

### 5. End

After `close-feature`: show the status table and recommend opening a **new session** for the next feature (`/feature`). If the context of this session grew large before the end, say so earlier and propose continuing in a new session: the stage is recoverable from the files.

## Rules

- One feature per session and per branch.
- Interviews (research, spec) happen here in the main conversation; execution runs in role sub-agents through `implement-and-evaluate`.
- Never skip the human check, and never mark `done` outside `close-feature`.
