# Stack notes: Next.js + PostgreSQL (+ an ORM)

Lessons from running the kit on a Next.js, PostgreSQL and Prisma project. Use them when the decided stack matches; propose the matching lines for `AGENTS.md` Gotchas in F00.

## Environment
- **Stale `.next` cache** after installing a dependency or an interrupted session causes an endless reload ("HMR hash mismatch", Fast Refresh loop). The reset command should stop the app, delete `.next/` and start again.
- **Docker port already taken** by another project's database is common on developer machines. Check the port before starting and fall back to a free one (checklist item 2); never stop someone else's container.
- Run the dev server only through the start script (background, log file, process id), never directly from an agent's shell, or the agent's command never returns.

## Tooling
- **shadcn/ui CLI** generates `import { cn } from "cn"` and adds a `cn` package in some setups. Import from the project's own `@/lib/utils` instead and remove the package; otherwise the dead-code check (knip) fails.
- Next.js changes conventions between major versions (for example route protection moved from `middleware` to `proxy`). Pin the version in `AGENTS.md` and tell agents to read the docs shipped in `node_modules/next/dist/docs/` before using an API.
- The pre-commit hook manager (husky) installs its hooks through the `prepare` script. A clone where `prepare` did not run commits without gates: the start command or the README must run it, and F00's contract proves a bad commit is rejected.
- With husky, `core.hooksPath` points to its folder and git ignores `.git/hooks`: wire the kit's commit-msg check in `.husky/commit-msg` (`node .claude/hooks/commit-msg.js "$1"`).

## Windows
- **Vitest and the drive letter**: run tests with the project path starting with an upper-case drive (`D:`), for example from PowerShell. With `d:` the runner can load two copies of itself and every suite fails with "Cannot read properties of undefined (reading 'config')".
- Keep shell scripts with LF line endings (`.gitattributes`), or bash scripts fail with `\r` errors.

## Tests
- Integration tests against a real PostgreSQL: create a disposable database per run from the server URL, apply migrations, drop it at the end.
- End-to-end tests run against the app started by the start command, serially, and start it when the health URL does not answer.
