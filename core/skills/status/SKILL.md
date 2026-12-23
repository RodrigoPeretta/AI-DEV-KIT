---
name: status
description: "Shows where the project stands: an overview by wave, the features in progress (who and at which stage) and what can start; '/status F02' details one feature (who, branch, stage, what it frees, the steps of its journal); '/status all' lists every PRD feature with wave, dependencies, status and the exact command to run next (on the short path, every delivery of docs/plan.md); the features ready to start, open questions that block them, and whether there are done features waiting for a release. Read-only; computed by a script, not by the model. Use when the user asks 'where are we?', 'what's next?', 'which features are ready?' or runs /status. Optionally regenerates docs/ROADMAP.md."
---

# Status

Run the script and show its output as is:

```
node .claude/skills/status/scripts/status.mjs            # overview, in progress, can start
node .claude/skills/status/scripts/status.mjs F02        # one feature in detail
node .claude/skills/status/scripts/status.mjs all        # every feature in one table
node .claude/skills/status/scripts/status.mjs pick       # what /feature shows: one sentence, every feature by situation
```

Pass on what the user typed after `/status` (`F02`, `all`). The words come in the language of the project's documents (AGENTS.md).

Example of `/status` with a team (shortened):

```
## Project
| Wave | Features | Done | In progress | Can start |
|---|---|---|---|---|
| 1 | 3 | 3 | - | - |
| 2 | 5 | - | 2 | 3 |
| **Total** | **8** | **3 (38%)** | **2** | **3** |

## In progress
| Feature | Who | Stage | Since |
|---|---|---|---|
| F03 People registry | ana (you) | implementing | 2026-12-23 |
| F04 School network | bia | spec ready | 2026-12-23 |

## Can start
| Feature | Wave | Frees |
|---|---|---|
| F07 Item bank | 2 | F08 |

Waiting: F05 (F03, F04).

Next: /feature F03 (resume)
```

Example of `/status F04` (shortened):

```
## F04 School network
| | |
|---|---|
| Who | bia |
| Branch | `f04-school-network` |
| Stage | implementing |
| Now | Step 3: developer, phase 2 of 6 |
| Depends on | F01, F02 |
| Frees | F05, F06 |

### Steps
| Step | Role / agent | Result | Time | Tokens |
|---|---|---|---|---|
| 1 Preflight | orchestrator | branch up to date, env up | 2m | - |
| 2 Tests | tester | 96 cases, red for the right reason | 9m | 180k |
```

Show the output as the script printed it: no table of your own, no columns added or removed, no reordering. One line of advice at most, after it.

- `--write-roadmap` also writes `docs/ROADMAP.md` (a generated file with the same table; commit it with `docs(project): update roadmap` when it changed).
- With a team on GitHub (`../_shared/team.md`), the tables have a **Who** column: who claimed each feature. A feature claimed by someone else shows the stage read from their pushed branch (`writing spec`, `spec ready`, `implementing`, `verified`...), or `in progress` when the branch is not on the remote yet, and is not ready. Reading it costs one `git fetch`; offline, it shows `in progress`. Without GitHub, with one person or offline, the column is left out. `docs/ROADMAP.md` never has it, because claims change all the time.
- `--json` returns the same data for other skills (`start-project`, `/feature`, `close-feature` use it to pick the next step).

Do not recompute or reinterpret the table. If the script fails, show the error and the likely cause (missing or invalid `docs/prd_progress.json`).

- On the short path, `docs/progress.md` shows each rule and is updated by a hook; point to it.

After the table, add at most one line of advice when it helps (for example, "F02 and F03 are both ready and independent: one session each").
