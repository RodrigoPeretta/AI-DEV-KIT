---
name: status
description: "Shows where the project stands: every PRD feature (or, on the short path, every delivery of docs/plan.md) with wave, dependencies, status and the exact command to run next, the features ready to start, open questions that block them, and whether there are done features waiting for a release. Read-only; computed by a script, not by the model. Use when the user asks 'where are we?', 'what's next?', 'which features are ready?' or runs /status. Optionally regenerates docs/ROADMAP.md."
---

# Status

Run the script and show its output as is:

```
node .claude/skills/status/scripts/status.mjs
```

- `--write-roadmap` also writes `docs/ROADMAP.md` (a generated file with the same table; commit it with `docs(project): update roadmap` when it changed).
- With a team on GitHub (`../_shared/team.md`), the table has a **Who** column: who claimed each feature. A feature claimed by someone else shows the stage read from their pushed branch (`writing spec`, `spec ready`, `implementing`, `verified`...), or `in progress` when the branch is not on the remote yet, and is not ready. Reading it costs one `git fetch`; offline, it shows `in progress`. Without GitHub, with one person or offline, the column is left out. `docs/ROADMAP.md` never has it, because claims change all the time.
- `--json` returns the same data for other skills (`start-project`, `/feature`, `close-feature` use it to pick the next step).

Do not recompute or reinterpret the table. If the script fails, show the error and the likely cause (missing or invalid `docs/prd_progress.json`).

- On the short path, `docs/progress.md` shows each rule and is updated by a hook; point to it.

After the table, add at most one line of advice when it helps (for example, "F02 and F03 are both ready and independent: one session each").
