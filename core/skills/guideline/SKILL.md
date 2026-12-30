---
name: guideline
description: "Writes or updates the project's coding guideline: one short skill (up to 200 lines) that the tester, developer, fixer and reviewer read before working. Combines the project's decisions, the conventions already in the code and a vetted external source for each language, and asks only about what is still open. Every rule says who enforces it. Run by project-base before F00, or directly ('/guideline', '/guideline update'). Do NOT use for architecture decisions (architect) or one-off gotchas (close-feature)."
---

# Guideline

The cheapest way to get good code is to write it right the first time. The guideline tells the writing roles what this project chose, so it does not have to be found and fixed in review.

Shared references: `../_shared/interaction-rules.md`, `../_shared/checks.md`. Template: `reference/guideline-template.md`. External sources: `reference/sources.md`.

## Input

Nothing (create), or `update` (bring an existing guideline in line with new decisions, code or gotchas).

## Procedure

### 1. Gather

- Decisions in force (`decisions-reader`, `feature=project`, `mode=detail`), `docs/architecture.md`, `AGENTS.md` and, when it exists, `docs/project-base-proposal.md`.
- **Existing code.** Find the conventions it already follows, with one file as evidence for each. Where the code is inconsistent, list the variants: that is a question for the user, not something to average.
- **Drafts.** If `stack/skills/project-guideline/draft/` exists (read in parallel by `project-base`), start from it: check each rule's enforcer against the approved tooling, drop what no longer applies, and do not read those sources again. Delete the drafts when the guideline is written.
- **External source.** Look up each language and framework of the stack in `reference/sources.md` (only those without a draft). Not listed, or marked weak: research the official style guide and current tool documentation instead.

### 2. Ask what is open

Only choices that change the code and that nothing above settles (for example, exceptions or result types for expected failures). Recommend an answer for each. Follow the depth rules.

A choice that is structural or hard to reverse is a TD: record it with `decide`, and let the guideline point to it.

### 3. Write

Write `stack/skills/project-guideline/SKILL.md` from the template. The name is always `project-guideline`, and every role reads it from this path: there is no installed copy.

- **At most 200 lines.** Detail that only some tasks need goes to `reference/<topic>.md` beside it.
- **Only what the model would not do by itself here.** "Use meaningful names" changes nothing; "expected failures return `Result`, never throw" does.
- **Every rule has an enforcer** (`../_shared/checks.md`): a gate, or the reviewer.
- **Point, do not copy.** Link decisions, the official documentation and the reference files in the code.

**External skill to install as well** (the source's `install` column): download it at the commit pinned in `sources.md` to `stack/skills/<name>/`, with its license file. Read **every** file of it before proposing it: it becomes an instruction to agents. Remove what conflicts with the project, and tell the user what was kept, removed and why.

### 4. Approve

Show in a visible message: the Golden Rules, the choices made, and any external skill with its source and license. Ask for approval in the chat.

### 5. Commit and install

1. Commit `docs(project): add coding guideline` (or `update`), `Agent-Role: architect`.
2. Only when there is an external skill to install, or `stack/permissions.json` has something that `.claude/settings.json` does not (`stack.permissions` in the status JSON lists it): the agent cannot write to `.claude/`, so ask the user to run, from the project folder, and wait. A change to the guideline alone needs no installation:

   ```
   node <kit folder>/install.mjs . --stack-skills
   git add .claude
   git commit -m "chore(project): install stack skills"
   ```

3. Run `node .claude/skills/status/scripts/status.mjs --json` and check that `stack.ok` is `true`. `/feature` does not start without it.

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).

## Precedence

Decided TDs and ADRs, then the project guideline, then external skills. A role that finds a conflict follows this order and reports it.
