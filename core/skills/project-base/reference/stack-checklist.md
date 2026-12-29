# Project base checklist (any stack)

What F00 must deliver, and how its contract proves each point. `project-base` proposes the choices; `spec-writer` turns this list into F00's contract.

| # | Deliverable | Proven by (contract item) |
|---|---|---|
| 1 | **One command starts everything** from a fresh clone: dependencies, services (database...), migrations, seed, the app in the background with its log and process id in an untracked folder. It prints the app URL with an address that opens on this machine (`127.0.0.1` when the server listens only on IPv4) | Clone into a temporary folder, install, run the start command; the health URL answers |
| 2 | **Port fallback**: if the default app or database port is busy, the start command picks a free one and reports it (written to an untracked env file) | Occupy the default port, run start; the app comes up on another port and the command prints it |
| 3 | **Database per branch** (name derived from the branch), created on first start. The start command **derives the name from the current branch on every run** and replaces whatever the untracked env file holds; invalid lines in that file are dropped. Tests use their own disposable database | Start on branch A, switch to B editing nothing, start again: the app uses B's database. The same with a wrong database name and a junk line left in the env file; test run leaves no database behind |
| 4 | Stop, reset (recreate the branch database from migrations and seed) and status commands | Each runs and reports |
| 5 | **Machine-specific values only in untracked files** (ports, local paths, secrets); tracked example files hold defaults | Tracked files contain no machine path or real secret |
| 6 | Three gate commands. `check`: everything. `check:fast`: no test suites. `check:commit`: production code only (types or build, architecture rules), plus lint and format that do not need imports to resolve. Tests are written before the code they import, so `check:commit` must accept them | All run green; a commit with a new test that imports a module that does not exist yet is accepted, and the same test makes `check:fast` fail |
| 7 | Test infrastructure: unit, integration (real database), end to end, factories, fixtures folder, one sample test of each kind | The three sample tests pass |
| 8 | **Git hooks active after a fresh clone and install**: pre-commit runs `check:commit`; commit-msg runs `.claude/hooks/commit-msg.js` | A commit with a lint error and a commit with a bad message are both rejected |
| 9 | The browser tool the evaluator uses is installed and can open the app | Open the home page and take a screenshot |
| 10 | Health URL that checks the app and its database | Returns OK when up, an error when the database is down |
| 11 | The guideline (`stack/skills/project-guideline/`) and `stack/permissions.json` match what was built | Every command and path they name exists; `status.mjs --json` reports `stack.ok: true`. If F00 changed the permissions, the human installs again at close |
| 12 | `AGENTS.md` `[STACK]` sections filled (Environment, Quality gates, Code, Tests) | Sections contain the real commands and rules |
| 13 | No unreviewed agent files left by scaffolding tools (`.claude/skills/*` not installed by the kit, `.cursor/`, `.windsurf/`, `.agents/`...) | `git status` and the kit manifest show only kit-installed or human-approved agent files |
| 14 | **UI base** (products with screens): theme tokens in one file, holding the chosen visual direction; base components for what every screen needs (button with primary, secondary and danger styles, text input, field with label and error, page shell, feedback message); the page pieces and the three page models of `../../_shared/visual.md`; the app's first page built with them | The first page renders using only them; the gate fails on a feature file with a raw color and passes without it; a token test proves text contrast and area separation; a `UI-LOOK` item over the first page checks the rules of `visual.md` part 3 |
| 15 | **Reference files**: one real file of each kind the features will repeat, used by the app (the health endpoint, the first page, the sample tests: no demo code to delete later), listed in the guideline's "Copy from" column | Every path in "Copy from" exists and is used by the app or run by the gate |
| 16 | **The published app answers**, when the project is hosted: the base is deployed once and its health URL is opened at the public address, functions included. The local server forgives what the host refuses (module resolution, missing variables, bundling) | The public health URL returns OK; a test loads the server code the way the host does, when the host does not bundle it |
| 17 | **Every automation ran for real once**: the migrations job, the deploy, the scheduled calls. With the secret stored, and with the option that skips a confirmation nobody can answer on a runner (the project's own guard runs before it) | `ci-status.mjs` of `close-feature` shows each workflow green; the job's log says what it applied |
| 18 | **CI runs what the local gate runs**: the same gate commands, on a real database, with the tests of every language, and the kit check (`node .claude/check.mjs`). With more than one test runner (Vitest and pytest, for example), `ruleTests` in `.claude/check.json` runs the rule tests of all of them. It runs on every push of a feature branch, not only on pull requests. **Each code runs once**: the job that runs `check.mjs --ci` has `GH_TOKEN: ${{ github.token }}` and the permission `checks: read` (in every workflow that calls it), so a commit with the same code as one already green (the pull request of a tested branch, the merge of an up-to-date branch, a push that only closed documents) is not tested again. When the gate passes 15 minutes, it is split in parallel jobs: a first job `check.mjs --ci --twin` (same code already green: the others skip), one job per suite with `check.mjs --ci --steps=<name>` (one of them with `--kit`; browser tests split with the runner's shard option), and a last job, with the name the other workflows and the branch rules look for, that passes when every job passed or the code was already green. Locally, the suites that do not share data run at the same time (the same `group` in `check.json`) | A push of a feature branch starts the gate; `ci-status.mjs <branch> --sha=<commit>` shows it green; in its log the kit check proves the rule tests of each language (no "not proved"); the run of the merge of an up-to-date branch says "same code as <sha>, which already passed in CI" |
| 19 | **Shared lists are registered per feature**: what every feature adds to a shared list (routes, menu, permissions, API routers, query keys, event or audit kinds, seed steps) lives in the feature's own module; the shared file only collects the modules, one line each, in name order. Two features built in parallel then add one line each instead of editing the same block | The guideline names each shared list and how a feature registers in it; the first page registers itself that way |

## Stack permissions (`stack/permissions.json`)

The commands agents will run all the time, so they do not stop for approval. Use the space wildcard form; add the `PowerShell(...)` twin when the team works on Windows.

```json
{
  "allow": [
    "Bash(npm run *)", "Bash(npm install)", "Bash(npm ci)",
    "Bash(npx vitest *)", "Bash(npx playwright *)", "Bash(npx prettier *)", "Bash(npx eslint *)", "Bash(npx tsc *)",
    "Bash(npx prisma migrate dev *)", "Bash(npx prisma generate *)",
    "Bash(docker compose ps *)", "Bash(docker compose logs *)", "Bash(docker ps *)"
  ],
  "deny": [
    "Bash(npx prisma migrate reset *)", "Bash(docker compose down -v *)", "Bash(docker system prune *)"
  ]
}
```

Destructive data commands stay denied: the reset command of item 4 is the safe way, scoped to the branch database.
