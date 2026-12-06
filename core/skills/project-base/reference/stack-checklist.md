# Project base checklist (any stack)

What F00 must deliver, and how its contract proves each point. `project-base` proposes the choices; `spec-writer` turns this list into F00's contract.

| # | Deliverable | Proven by (contract item) |
|---|---|---|
| 1 | **One command starts everything** from a fresh clone: dependencies, services (database...), migrations, seed, the app in the background with its log and process id in an untracked folder | Clone into a temporary folder, install, run the start command; the health URL answers |
| 2 | **Port fallback**: if the default app or database port is busy, the start command picks a free one and reports it (written to an untracked env file) | Occupy the default port, run start; the app comes up on another port and the command prints it |
| 3 | **Database per branch** (name derived from the branch), created on first start; tests use their own disposable database | Start on two branches; two databases exist; test run leaves no database behind |
| 4 | Stop, reset (recreate the branch database from migrations and seed) and status commands | Each runs and reports |
| 5 | **Machine-specific values only in untracked files** (ports, local paths, secrets); tracked example files hold defaults | Tracked files contain no machine path or real secret |
| 6 | `check` (everything) and `check:fast` (no test suites) gate commands | Both run green |
| 7 | Test infrastructure: unit, integration (real database), end to end, factories, fixtures folder, one sample test of each kind | The three sample tests pass |
| 8 | **Git hooks active after a fresh clone and install**: pre-commit runs `check:fast`; commit-msg runs `.claude/hooks/commit-msg.js` | A commit with a lint error and a commit with a bad message are both rejected |
| 9 | The browser tool the evaluator uses is installed and can open the app | Open the home page and take a screenshot |
| 10 | Health URL that checks the app and its database | Returns OK when up, an error when the database is down |
| 11 | The guideline (`stack/skills/project-guideline/`) and `stack/permissions.json` match what was built | Every command and path they name exists; `status.mjs --json` reports `stack.ok: true`. If F00 changed them, the human installs again at close |
| 12 | `AGENTS.md` `[STACK]` sections filled (Environment, Quality gates, Code, Tests) | Sections contain the real commands and rules |
| 13 | No unreviewed agent files left by scaffolding tools (`.claude/skills/*` not installed by the kit, `.cursor/`, `.windsurf/`, `.agents/`...) | `git status` and the kit manifest show only kit-installed or human-approved agent files |
| 14 | **UI base** (products with screens): theme tokens in one file; base components for what every screen needs (button, text input, field with label and error, page shell, feedback message); the app's first page built with them | The first page renders using only them; the gate fails on a feature file with a raw color and passes without it |
| 15 | **Reference files**: one real file of each kind the features will repeat, used by the app (the health endpoint, the first page, the sample tests: no demo code to delete later), listed in the guideline's "Copy from" column | Every path in "Copy from" exists and is used by the app or run by the gate |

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
