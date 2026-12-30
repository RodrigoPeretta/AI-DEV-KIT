---
name: start-project
description: "Entry point of an ai-dev-kit project. Checks the ground (git, ownership, kit installed), sizes the request and picks the path: the short one (/build) for small projects, the default, or the full one. On the full path, sets the project's language and working mode in AGENTS.md, creates the integration branch, then leads the project-level stages with a pause between them: analyst (PRD) → architect (decisions, ADRs, architecture) → refinement of the PRD → project base proposal (F00). Resumes from where the project stopped. Use to start a new project or when unsure what comes next at project level ('/start-project', '/start-project <request or file>', '/start-project full'). Do NOT use inside a feature's cycle (/feature)."
---

# Start Project

Shared references: `../_shared/interaction-rules.md`, `../_shared/feature-state.md`.

## Stages of the full path

| # | Stage | Skill | Done when |
|---|---|---|---|
| 0 | Ground and working mode | this skill | `AGENTS.md` Language and Working mode filled; integration branch exists |
| 1 | Analyst | `prd-writer` | `docs/PRD.md` and `docs/prd_progress.json` exist |
| 2 | Architect | `architect` | `docs/architecture.md` and `technical-decisions-architecture.md` (decided) exist |
| 3 | Refinement | `prd-writer refine` | the PRD records "Refined after architecture" in its history, or the user skipped it |
| 4 | Project base | `project-base` | `docs/project-base-proposal.md` is approved and the guideline is installed |
| → | Features | `/feature F00` | — |

## Procedure

### 1. Check the ground

Stop with the fix when something is wrong:
- **Not a git repository**: `git init -b main`, then reinstall the kit.
- **"dubious ownership"** from `git status`: the folder was created from an Administrator terminal. Recreate it from a normal terminal (preferred over adding a `safe.directory` exception).
- **Kit not installed** (`.claude/ai-dev-kit.json` missing) or hooks missing in `.claude/settings.json`: run the installer.
- **commit-msg hook not active** (`.git/hooks/commit-msg` without the kit's marker and no `core.hooksPath`): say how to wire it.

Then, when the repository has **no commit yet**, check the author e-mail (`git config user.email`) before the first commit. If it is a personal address (not a `noreply` one) and the project may be pushed to GitHub or any public place, say so in one line: every commit carries that e-mail forever, GitHub refuses pushes that expose a private e-mail, and changing it later means rewriting history. Ask with `AskUserQuestion`: keep it, or set the project's `user.email` to the user's noreply address (GitHub: Settings > Emails), which the user gives. Set it with `git config user.email` (this repository only). Skip silently when the e-mail is already a `noreply` one or the repository has commits.

### 2. Size the project

Skip this when `docs/prd_progress.json` exists (full path, step 3) or `docs/plan.md` exists (invoke the `build` skill; with the argument `full`, take the full path and use the plan as the analyst's input).

Read the request: the argument, the file it names, or a request document in the project root. If there is none, ask one thing ("Tell me what you want to build, in your own words") and wait.

| Path | When |
|---|---|
| **Short** (default) | One person or a pair, up to about 8 features, a stack with no unknowns. Detail, money or permissions in the request do not make it large: the short path handles risk |
| **Full** | A concrete reason: several people building at the same time, many features over months, integrations that need research, outside audit or regulation, or the user asked for it |

In doubt, short: it can grow into the full path later. Say the size and the reason in one or two lines, the cost of the other option (the full path has a PRD, architecture and a tested, evaluated and reviewed cycle per feature: several times slower), and let the user switch. Do not make it a separate question when the path is short: go on and put it at the top of the next message.

**Short path:** set the language to the user's in `AGENTS.md` (Working mode: path `short`, the rest deleted), no question about it. If the repository has no commit, commit the kit installation on `main` (`chore(project): install ai-dev-kit`, `Agent-Role: orchestrator`). Then invoke the `build` skill and follow it; the steps below do not apply.

### 3. Detect where the project is (full path)

Use the table above, the files and `node .claude/skills/status/scripts/status.mjs --json`. Say in one line what was found and which stage comes next. If the project is past stage 4, show the status table and hand over to `/feature`.

An existing codebase (brownfield): say so; the analyst and architect stages describe what exists before proposing what is new, and `project-base` keeps the tooling that works.

### 4. Stage 0: language and working mode

Only what `AGENTS.md` still has as `<to be defined>`:
1. **Language**: conversation and documents (commit messages are always English). Take it from how the user writes, without asking, and **say it in one line** ("I will talk and write the documents in Portuguese; commits stay in English") so the user can change it.
2. **Depth**: `simple`, `normal` (recommended) or `advanced` (see `interaction-rules.md`).
3. **Human check**: `essential` (recommended) or `complete`.
4. **Integration**: `develop` (recommended: features merge into `develop`, `/release` promotes versions to `main`) or `trunk`.
5. **Remote**: `local` or `pr`.

Write the answers in `AGENTS.md` and set `integration_branch` in `prd_progress.json` once it exists.

Then the branches: if the repository has no commit, commit the kit installation on `main` (`chore(project): install ai-dev-kit`, `Agent-Role: orchestrator`). With `develop` integration, create `develop` from `main` and switch to it. Project-level documents are committed on the integration branch.

### 5. Stages 1 to 4

Run each stage by invoking its skill. After each one:
- show what it produced (files, counts, open points) in a visible message;
- say what the next stage does;
- **recommend where to continue**: after the interview stages (1 Analyst and 2 Architect), recommend a **new session** (the next stage reads the PRD, decisions and architecture from disk, so nothing is lost and the context starts small). After stages 0 and 3, continuing in the same session is fine. If the session's context is already large, recommend a new session after any stage;
- ask whether to continue (here or in a new session). The user can stop and come back later with the next stage's command, or `/start-project`, which finds where the project stopped.

**In the same session, the user never types the next stage's command**: you invoke the stage's skill yourself. Do not show skill names as something to run ("Stage 1, Analyst (`/prd-writer`)" reads like an instruction); name the stage by what it does. Ask **one** thing at a time: first whether to continue; once the user says yes, invoke the skill and ask its first question plainly (for stage 1: "Tell me about the product idea: what it is and who it is for. Answer right here."). When recommending a new session, say exactly what to type there: **the next stage's own command**, so that the step is visible: `/architect` (stage 2), `/prd-writer refine` (stage 3), `/project-base` (stage 4), `/feature F00` (features). Each of those skills, when it ends, says the next command in the same way.

Stage 3 runs `prd-writer refine` with the reason "after architecture". The user may skip it when the architecture changed nothing in the features; record "Refinement skipped: no impact" in the PRD history.

### 6. Hand over

After stage 4: show the status table (`status` skill), explain the feature loop in three lines (one feature at a time with `/feature`, one session for the spec and another to build; it ends at the human check and `close-feature`; versions with `/release`), and recommend starting with `/feature F00` in a new session.

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- Interviews happen in the main conversation; never in a sub-agent.
- Never skip a stage silently. Skipping is the user's decision and is recorded.
- Project-level work only. Feature work belongs to `/feature`.
