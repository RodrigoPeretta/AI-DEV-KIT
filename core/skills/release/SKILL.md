---
name: release
description: "Cuts a version: runs the full regression on the integration branch, computes the next semantic version and the changelog from the Conventional Commits (with a tested script), shows them for human approval, then commits the changelog, merges the integration branch into main and tags vX.Y.Z. Use when the user wants a version of what is done ('/release', 'cut a release'). Do NOT use to close a single feature (close-feature)."
---

# Release

Shared references: `../_shared/commit-format.md`, `../_shared/interaction-rules.md`, `../_shared/feature-state.md`.

## Input

Nothing, or options: `deep` (also re-run the evaluator on the contract of every feature in the release), `version=<x.y.z>` (override the computed version; say why).

## Procedure

### 1. Preconditions

- Clean working tree.
- Read `Integration` in `AGENTS.md`:
  - `develop`: you release `develop` into `main`. Switch to `develop`.
  - `trunk`: you tag `main` itself; there is no merge step.
- No feature in `implementing`, `implemented` or `verified` has commits on the integration branch (it would not be done). Features in progress on their own branches are fine.

### 2. What goes in

Run `node .claude/skills/release/scripts/release-notes.mjs --json`. It gives the last release tag, the commits since then, the next version and the changelog section. "Nothing to release" ends here.

List the features that reached `done` since the last release (feature merges in the changelog) with their names from `prd_progress.json`. Compare with the PRD's **Release plan**: say which milestone this release completes (for example "MVP: F00, F01, F02 all done") or which features of the current milestone are still missing. A release before its milestone is complete is allowed; say so in the changelog section.

### 3. Regression

1. Reset the environment to a clean state with the project's commands (`AGENTS.md`) and start it.
2. Run the **full** gate (`check`): every test suite, including end to end.
3. With `deep`: dispatch the `evaluator` (`scope=full`) for each feature in the release, in parallel when the environment allows it, one at a time otherwise.

Any failure stops the release. Report it and propose the path (a fix through `/feature` for the affected feature, or a `fix(<scope>)` on the integration branch for something small). Do not tag a red build.

### 4. Approve

Show in a visible message: the version (and why: breaking, features or only fixes), the changelog section, the regression results, and what will happen (commit, merge, tag). Ask for approval in the chat. The user may edit the changelog wording or override the version.

### 5. Cut

On the integration branch:
1. Prepend the section to `CHANGELOG.md` (create it with a `# Changelog` title if missing). If the project has a version field in its manifest (for example `package.json`), set it to the new version.
2. Commit: `chore(release): vX.Y.Z` with `Agent-Role: release`.

Then, with `develop` integration:
3. `git switch main` and `git merge --no-ff develop` with the message `chore(release): vX.Y.Z` (same trailers).
4. `git tag -a vX.Y.Z -m "vX.Y.Z"` on `main`.
5. `git switch develop` and `git merge --ff-only main`, so both branches point at the same history.

With `trunk` integration: tag `main` after step 2.

Push branches and the tag only if the project has a remote **and** the user says so.

### 6. Report

Version, tag, the features included, where the changelog is, and the next step (`/status`).

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- Never tag after a failed regression.
- Never rewrite or move an existing tag.
- The version comes from the commits; an override is the user's explicit choice, recorded in the changelog section ("version set manually: <reason>").
