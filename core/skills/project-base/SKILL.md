---
name: project-base
description: "Proposes the project's foundation as ONE document for block approval: repository layout, tooling (package manager, lint, format, architecture rules, dead code), test infrastructure, browser tool, pre-commit and commit checks, CI, local environment (start, stop, reset, ports, database per branch, seed), gate commands, coding guideline and stack permissions. On approval, records the decisions, has the guideline written and installed, and defines what F00 Project base must build and prove. Usually run by start-project after the architecture; can be invoked directly ('/project-base'). Do NOT use for architecture decisions (architect) or to build the base (that is F00, through /feature)."
---

# Project Base (F00 proposal)

Tooling and foundation choices are many, mostly standard for a given stack, and some are expensive to change later (folder layout). They are always decided through **one proposal document** that the user approves in a block, whatever the depth setting.

Shared references: `../_shared/decision-format.md`, `../_shared/interaction-rules.md`, `../_shared/prd-format.md`, `../_shared/visual.md` (products with screens). What F00 must deliver and prove: `reference/stack-checklist.md`. Stack notes from earlier projects: `reference/stacks/` (read the one matching the decided stack, if any, and carry its lessons into the proposal and the Gotchas).

## Input

Nothing. Requires `docs/PRD.md` and the architecture decisions (stack, shape, data, delivery target). Without a decided stack, stop and point to `architect`.

## Procedure

### 1. Gather

Read the PRD, `docs/architecture.md`, the project decisions (`decisions-reader`, `feature=project`, `mode=detail`) and `AGENTS.md`. If the repository already has code or tooling (brownfield), list what exists: the proposal keeps what works and only proposes what is missing or broken.

For the decided stack, check the current stable versions of the tools you are going to propose.

**In parallel, the guideline's reading.** The stack is already decided, so the slow part of the guideline does not need to wait for this proposal. Right away, dispatch one agent **in the background** with the stack decisions and `../guideline/reference/sources.md`: it reads the external source of each language and framework (every file of it) and writes to `stack/skills/project-guideline/draft/<topic>.md` only the rules that apply to this project, at most 10 per topic, each with its origin, its license and the enforcer it would need (a lint rule, a type setting, a test, or the reviewer), plus what it left out and why. It installs nothing and changes nothing else. Meanwhile you write the proposal and talk with the user. If the session must end before it finishes, the guideline simply reads the sources itself later.

### 2. Write `docs/project-base-proposal.md`

In the document language. Start with a **summary table**, then one short section per area. For each item: the proposal, one line of why, the main alternative, and a mark ⚠️ when it is expensive to reverse.

| Area | Must cover |
|---|---|
| Repository layout | Top-level folders and the source layers, with the rule of what may import what ⚠️ |
| Package manager and runtime | Tool and version, lockfile, engine pinning |
| Language settings | Strictness level, path aliases |
| Lint and format | Tools, zero-warning policy, what runs on save versus in gates |
| Architecture rules | Tool and the initial layer rules (enforced, not only documented) |
| Dead code | Tool and what it checks |
| Tests | Unit, integration, end to end: runners, folders, how integration tests get a database, factories, fixtures path |
| Browser tool | What the evaluator uses to drive the UI, and how it is installed |
| UI base (products with screens) | Component library, theme tokens (colors, type, spacing, radius), the base components F00 builds and the page shell |
| Visual direction (products with screens) | Two or three directions in plain words, each with its palette, for the user to pick one (`../_shared/visual.md`, part 1). The page pieces and the three page models F00 builds (part 2). The identity can change later as token values; the areas being told apart cannot wait |
| Reference files | One real, working file of each kind the features will repeat (page, endpoint, use case, data access, each test level). Agents copy what exists, so the first one sets the standard |
| Shared lists | The lists every feature adds to (routes, menu, permissions, API routers, query keys, event kinds, seed): each feature registers in its own module and the shared file only collects, one line per feature, so parallel features do not edit the same block (checklist item 19) |
| Git hooks | Pre-commit (`check:commit`) and commit-msg (the kit's `.claude/hooks/commit-msg.js`), and the hook manager. They must be **active after a fresh clone and install**, not only configured |
| CI | Only if there is a remote: what runs on push and on pull requests. **The gate also runs on every push of a feature branch** (`f*`; a newer push cancels the run still going on the same branch), the same job as the pull request's, so what fails only on a clean runner shows up while the feature is built, not after the human check. The kit check runs in it, with every test language in its rule proof. A commit with the same code as one already green is not tested again (checklist item 18) |
| Hosted services | When the architecture has hosted pieces (cloud database, functions, storage): how each change reaches them **without the human running commands every feature and without agents holding production keys**. Database migrations are applied by CI with a secret the user stores once in the remote (for example a job that runs the database CLI's push on pushes that change the migrations folder); the deploy platform deploys on push. The gate blocks a destructive migration (drop, delete, truncate, a column type change that loses data) unless the migration carries an explicit approval marker the human adds; it reads the whole file without comments, not line by line, and has a test with the statement split over lines. One person: the CI targets the single cloud project, migrations additive. A team: a staging project on feature branches, production only on the release. The one-time setup (create the projects, store the secrets) is a short guide for the user, not a per-feature step |
| Where development runs ⚠️ | A **trade-off decision**, discussed even at simple depth. (1) Services in containers, app native: fast reload, simple debugging, short command allow list (recommended for small projects). (2) App and tests in containers too: matches CI, but slow file watching on Windows and longer, slower agent commands (rarely worth it locally). (3) Dev container with the agent inside: isolates the agent from the machine, so more commands can be allowed safely; needs WSL2 on Windows and more setup (recommended when the team wants agent isolation or fewer approvals) |
| Local environment | How services run (container, local install); start, stop, reset and status commands; **database per branch**; **port fallback when the default is busy**; seed and test user; health URL; machine-specific values (ports, paths) only in untracked env files |
| Gate commands | `check` (everything), `check:fast` (no test suites) and `check:commit` (production code; what pre-commit runs). What goes in each: `../_shared/checks.md` |
| Coding guideline | Which external source the `guideline` skill will start from (`../guideline/reference/sources.md`) and the choices it should make. The guideline itself is written after approval (step 5) |
| Stack permissions | The commands the agents will run all the time (package scripts, container, database CLI), proposed as an allow list in `stack/permissions.json`, installed by the human |
| AGENTS.md | The text of the `[STACK]` sections (Environment, Quality gates, Code, Tests) |

Before showing it, dispatch the `plan-reviewer` agent once with the proposal, the architecture and its decisions, asking for what is heavier than this project needs as much as for what is missing. Fix what holds.

### 3. Approve

Show the summary table in the chat (the full document is in the file) and ask for approval **in the chat**: "approve all", "approve all except <item>: <change>", or "discuss <item>". Discussing an item follows the depth rules for that item. Show the updated table after changes.

### 4. Record

On approval:
1. Write `docs/decisions/technical-decisions-project-base.md` (`features: [project]`), one TD per area, all decided, with reversibility and ADR candidate (the repository layout usually is one). Generate ADRs for the candidates with `adr-generate` and link them with `adr-link`.
2. Mark the proposal `Status: approved on YYYY-MM-DD`.
3. Update F00 in `docs/PRD.md` with its acceptance criteria:
   - the environment starts from a fresh clone with one command, even when the default port is busy;
   - each branch gets its own database, with no manual step when switching branches;
   - `check`, `check:fast` and `check:commit` run and pass, and a red test can be committed before its code exists;
   - a sample unit, integration and end-to-end test pass;
   - a bad commit is rejected by both git hooks (proven by trying one);
   - the browser tool opens the app;
   - with screens: the base components and theme tokens exist, the home page uses them, and the gate rejects a raw color in feature code;
   - with screens: the chosen direction is in the tokens, a token test proves text contrast and area separation, and the page pieces and the three page models exist, each model used by a real page;
   - the guideline's "Copy from" column points to a reference file for each kind;
   - the health URL answers, locally and, when the project is hosted, at the public address; every workflow has run green once;
   - the guideline and permissions in `stack/` match what was built, and the permissions are installed;
   - the `[STACK]` sections of `AGENTS.md` are filled.
4. Commit: `docs(project): approve project base proposal` (`Agent-Role: architect`).

### 5. Hand over

1. Write `stack/permissions.json` from the approved proposal (format in `reference/stack-checklist.md`).
2. Run the `guideline` skill, with the drafts of step 1 when they exist: what is left is to confirm each enforcer against the approved tooling and ask what is open, not to read the sources again. It ends with the user installing the permissions, so F00 is already built with both.
3. Next step: build F00 like any feature (`/feature F00`).

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- The proposal is a document to approve, not a sequence of questions.
- Recommend current, mainstream, well-maintained tools for the decided stack. Avoid novelty without a reason.
- Nothing is built here. F00 builds it, with its own spec, contract, evaluation and human check.
