# AGENTS.md

Operational entry point for any agent (Claude Code, Codex, Cursor) and for anyone joining the project. It is an **index**: it points to where things live and does not repeat them. It grows only from observed difficulty (`close-feature` proposes new lines; the human chooses).

<!-- Sections marked [STACK] are filled by the project's stack pack (built in F00). -->

## Project

- Product: <name>. PRD in `docs/PRD.md`, feature status in `docs/prd_progress.json`.
- Stack: [STACK] <language, framework, database, ORM, exact versions>.
- Architecture: `docs/architecture.md` (written by `/architect`).

## Language

<!-- Set by /start-project. Applies to every agent and skill in the project. -->
- Conversation with the user (questions, interviews, summaries, chat reports): **<to be defined>**
- Generated documents (PRD, architecture, specs, contracts, decisions, ADRs, reports): **<to be defined>**
- Commit messages: **English**, always (see `.claude/skills/_shared/commit-format.md`).
- Technical terms, code identifiers, commands and paths stay as they are.

## Working mode

<!-- Set by /start-project. -->
- Path: **<short | full>** (`short`: `docs/plan.md` and `/build`; `full`: PRD and `/feature`).
- Depth: **<simple | normal | advanced>** (how much discussion architecture, spec and research decisions get).
- Human check: **<essential | complete>** (what the human check shows in the chat; the full script always goes to the file).
- Integration: **<develop | trunk>** (`develop`: features merge into `develop` and `/release` promotes to `main`; `trunk`: features merge into `main`).
- Remote: **<local | pr>** (`pr`: the feature merge text becomes the pull request body).

## Workflow (ai-dev-kit)

**Any request, in any words: the `request` skill.** It works out the situation and does the work at the right size. To lead a project stage by stage: `/start-project`.

**Short path** (small projects): `docs/plan.md` holds the rules and deliveries; `/build` plans, builds the next delivery or makes a change, in one session and without role agents. The rest of this section does not apply.

**Full path:** it leads, pausing between steps: analyst (`/prd-writer`) → architect (`/architect`, project decisions and their ADRs) → refinement → **F00 Project base** (tooling and environment, approved as one proposal document).

The unit of work is the **PRD feature** (F00, F01, F02...). **One feature at a time: `/feature`**, one session for the spec and a new one to build and close (no argument = next feature ready to start). It creates the branch and leads, pausing between steps: research (if a technical choice is open) → spec, plan and contract → tests first (tester), implementation (developer), contract evaluation and code review, fixes → human check → `close-feature` (merge into the integration branch, `done`).

- Where the project stands and what to run next: `/status`.
- Change something already decided: `/decide "<what changed>"`.
- Cut a version: `/release` (full regression, changelog, version tag, merge into `main` after human approval).

## Where things live

| What | Where |
|---|---|
| Short path: rules, deliveries, choices | `docs/plan.md` |
| Record of each change | `docs/changes/` |
| PRD and status | `docs/PRD.md`, `docs/prd_progress.json` |
| Architecture (HLD + diagrams) | `docs/architecture.md` |
| Technical decisions (per feature or `project`) | `docs/decisions/technical-decisions-<slug>.md` |
| ADRs | `docs/adrs/ADR-NNNN-<slug>.md` |
| Feature spec, plan, contract, reports | `docs/F0x-<name>/` (`eval-report-*`, `review-report-*`, `orchestration-*`, `human-check-*`) |
| Technical debt (non-blocking findings, accepted shortcuts) | `docs/tech-debt.md` |
| Coding guideline | `stack/skills/project-guideline/` (read there; no installed copy) |
| Changelog | `CHANGELOG.md` (written by `/release`) |

## Inviolable rules

- **Decided decisions are constraints.** Do not contradict a TD in `docs/decisions/`; if you must, stop and ask (the path is `/decide`).
- **Business rules have numbers** (`docs/plan.md` or `docs/rules.md`), and the number is in the name of their tests. Never erase or bend one of those tests to make a change fit: ask.
- **Do not change the harness**: `.claude/` (settings, hooks, skills, agents) and existing gate files (git hooks, CI, lint and architecture configs). A hook blocks it; do not work around it. Ask the human.
- **Secrets never enter the conversation**: never print an env file with real values, not even filtered. `node .claude/hooks/env-names.js` lists the names and whether each is filled. If a value appears anyway, tell the human at once so it can be changed.
- **`done` only through `close-feature`**, after the human check (short path: only after the user approved the delivery). Never set `done` by hand.
- **Done means verifiable**: run the gates, start the environment and show the evidence before saying something is finished.
- Commits follow `.claude/skills/_shared/commit-format.md`. Never `--no-verify`, never rewrite history (`--force`, `reset --hard`).
- Do not create temporary files in the project root.

## Shell and tools

Every shell command that is not on the allow list stops the work for a human approval. Keep commands simple and predictable:
- **Read and search with the file tools** (Read, Grep, Glob), never with `cat`, `head`, `tail`, `sed -n`, `grep`, `find` or `ls` through the shell. **Edit with Edit or Write**, never with `sed -i`, `echo >` or `tee`.
- **Run commands from the project root.** The shell already starts there: no `cd`. When another folder is needed, use the command's own option (`git -C <dir>`, `npm --prefix <dir>`).
- **Group independent calls** in one message. A chain of commands is approved only if each part is; avoid inline variable assignments and inline scripts (`python -c`, `node -e`).
- **Prefer the project's scripts** (`npm run ...`, see Quality gates and Environment): they are on the allow list. A helper script you need goes in the session's scratchpad and runs as `node <file>`.
- **Anything that can hang runs with a timeout**, and you stop what you started.

## Environment [STACK]

- Start: `<command>`; app at `<URL>`.
- Stop: `<command>`. Reset local state: `<command>`.
- Test user (seed): `<email>` / `<password>`.
- Machine-specific settings (ports, paths) live in untracked env files, never in decisions or tracked files.

## Quality gates [STACK]

- **`node .claude/check.mjs`: whether the work can be delivered.** Everything below plus secrets and dependencies; the pull request runs the same. What it runs is in `.claude/check.json`.
- `<command>`: typecheck, lint (zero warnings), architecture rules, dead code and tests. Use the existing gates; do not create parallel validation.
- `<fast command>`: the same without test suites.
- `<commit command>`: production code only; it is what the pre-commit hook runs, so tests can be committed before the code they test.

## Code [STACK]

- Before writing, fixing or reviewing code, read `stack/skills/project-guideline/SKILL.md` (update it with `/guideline update`). Decided TDs win over it.
- <layer rules, measurable conventions, where configuration lives>

## Tests [STACK]

- Browser navigation and validation: <browser tool>.
- <stack test rules: folders, factories, how integration tests get a database>

## Gotchas

<!-- Filled from observed errors. One line per gotcha. -->
