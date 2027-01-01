---
name: status
description: "Shows where the project stands, for whoever follows it: progress bars by wave, the features in progress (who, stage, for how long), what needs attention (a feature left behind, no push for days, a third fix cycle, a failure, an open question), what was done recently and what comes next. '/status F02' details one feature (who, branch, stage, what it frees, the steps of its journal); '/status all' shows every feature, one table per wave. Read-only; computed by a script, not by the model. Use when the user asks 'where are we?', 'how is the project going?', 'what is late?' or runs /status. Optionally regenerates docs/ROADMAP.md."
---

# Status

Run the script and show its output as is. **The user does not see tool output**: the terminal folds it inside the command. Running the script is not showing it: paste its whole output into your reply, unchanged, as the first thing in the message, and only then write your own lines.

```
node .claude/skills/status/scripts/status.mjs            # the overview
node .claude/skills/status/scripts/status.mjs F02        # one feature in detail
node .claude/skills/status/scripts/status.mjs all        # every feature, one table per wave
node .claude/skills/status/scripts/status.mjs pick       # what /feature shows: one sentence, every feature by situation
```

Pass on what the user typed after `/status` (`F02`, `all`). The words come in the language of the project's documents (AGENTS.md). The output is markdown with emoji bars (🟩 done, 🟨 started, ⬜ missing); it renders as tables.

**Needs attention** is computed, nobody marks it:
- 🕒 left behind: ready to start, from a wave before the one in progress, and nobody took it;
- 🛑 a feature in progress with no push for more than a day (each stage pushes, `../_shared/team.md`);
- 🔁 a third fix cycle (the journal's Cycle); ❌ failed; ⛔ merge blocked;
- ❓ an open question of the PRD.

**Pace and estimate**, after the waves, once a feature is done: build time per criterion of the PRD (from the spec commit to the close commit of each done feature), times the criteria left; with the people working in parallel (the ones with a claim) and a range from the fastest to the slowest feature measured, with its confidence (low under 4 measures, medium under 8). No date: the kit does not know how many hours a day the team works.

Example of `/status` (shortened):

```
### School network

**Progress** 🟩🟩🟩🟨🟨⬜⬜⬜⬜⬜ **3 of 10 (30%)**

| Wave | | |
|---|---|---|
| 1 | 🟩🟩🟩🟩🟩🟩🟩⬜⬜⬜ | 2 of 3 · F00b left behind |
| 2 | 🟨🟨🟨🟨⬜⬜⬜⬜⬜⬜ | 0 of 5 · 2 in progress |

**🔨 In progress**

| | ID | Feature | Who | Stage | For |
|---|---|---|---|---|---|
| 🔨 | F03 | People registry | Ana | 🟩🟩🟩⬜⬜⬜ build | 5h |
| 📝 | F04 | School network | Bia | 🟩⬜⬜⬜⬜⬜ spec | 2h |

**⚠️ Needs attention**

- 🕒 **Cloud environment (F00b)** was left behind: it is from wave 1, ready since 22/12 and nobody took it. It holds up F13 and F17.

**✅ Done recently**

| ID | Feature | Who | When |
|---|---|---|---|
| F02 | Design system | Ana | 23/12 |

**⏭️ Next up:** Item bank · Public search
```

Example of `/status F04` (shortened):

```
## F04 School network
| | |
|---|---|
| Who | Bia |
| Branch | `f04-school-network` |
| Stage | 🟩🟩🟩⬜⬜⬜ build |
| Now | Step 3: developer, phase 2 of 6 |
| Depends on | F01, F02 |
| Frees | F05, F06 |

### Steps
| Step | Role / agent | Result | Time | Tokens |
|---|---|---|---|---|
| 1 Preflight | orchestrator | branch up to date, env up | 2m | - |
| 2 Tests | tester | 96 cases, red for the right reason | 9m | 180k |
```

`/status all` has the progress line, then one table per wave (icon, ID, feature, who, stage bar, depends on, frees), and the waves that only wait in one table with what each one is missing.

Show the output as the script printed it: no table of your own, no columns added or removed, no reordering. One line of advice at most, after it.

- `--write-roadmap` also writes `docs/ROADMAP.md` (a generated file with the plain table of every feature, without who and bars, so that it stays stable; commit it with `docs(project): update roadmap` when it changed).
- With a team on GitHub (`../_shared/team.md`), **Who** is the person who claimed the feature (the first name of their GitHub profile or of their commits here), and for a done feature, who closed it. A feature claimed by someone else shows the stage read from their pushed branch (`writing spec`, `spec ready`, `implementing`, `verified`...), or `in progress` when the branch is not on the remote yet, and is not ready. Reading it costs one `git fetch`; offline, it shows `in progress`. Without GitHub, with one person or offline, the column is left out. `docs/ROADMAP.md` never has it, because claims change all the time.
- `--json` returns the same data for other skills (`start-project`, `/feature`, `close-feature` use it to pick the next step).

Do not recompute or reinterpret the table. If the script fails, show the error and the likely cause (missing or invalid `docs/prd_progress.json`).

- On the short path, `docs/progress.md` shows each rule and is updated by a hook; point to it.

After the table, add at most one line of advice when it helps (for example, "F02 and F03 are both ready and independent: one session each").
