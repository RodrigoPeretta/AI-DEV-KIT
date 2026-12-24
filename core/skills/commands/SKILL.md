---
name: commands
description: "Help of the ai-dev-kit: the commands a person runs, grouped by moment (start, day to day, team, decisions, version), each with one line on when to use it, and the one to run now in this project. Read-only. Use when the user runs /commands, or asks 'which commands are there?', 'how do I use the kit?', 'what do I run now?'. Not /help: that one is Claude Code's own."
---

# Commands (help of the kit)

1. See which path the project is on: `docs/prd_progress.json` exists → full path; `docs/plan.md` exists → short path; neither → not started.
2. Show the table of that path (below), in the user's language, as it is: same rows, same order, no commands added. The examples in the second column stay as written.
3. End with **Now:** and the command to run, with its reason in a few words:
   - full path: the `next` of `node .claude/skills/status/scripts/status.mjs --json` (for example `/feature F03 (resume)`);
   - short path: `/build`, or what `docs/progress.md` says is pending;
   - not started: `/start-project`, or just say what you want to build.

With `/commands <command>` (for example `/commands status`), show exactly this, in the user's language:
1. one line: the command in bold, a colon, and the "When" of its row;
2. a table `Form | What it shows`, one row per form of the command (the forms in its SKILL.md: arguments and options a person types), each in one short sentence.

Nothing else: no output examples from that SKILL.md, no flags only other skills use (`--json`, `--write-roadmap`), no advice. A command not in the tables: say so in one line and show the table of the path.

Example, `/commands status`:

```
**/status**: where the project stands: progress, who is on what, what needs attention, estimate.

| Form | What it shows |
|---|---|
| `/status` | the overview: progress by wave, in progress (who, stage, for how long), what needs attention, pace and estimate, done recently and next up |
| `/status F03` | one feature in detail: who, branch, stage, what is happening now, what it depends on, what it frees and the steps of its journal |
| `/status all` | every feature, one table per wave |
| `/status pick` | the table `/feature` shows: one sentence and every feature by situation |
```

## Full path

| | Command | When |
|---|---|---|
| **Start** | just say what you want | any request in your own words: the kit routes it (`I want...`, `fix...`, `it also needs...`) |
| | `/start-project` | the first time in a project: sizes it and picks the path |
| **Day to day** | `/feature` | shows every feature by situation and suggests one; starts nothing |
| | `/feature F03` | builds F03: spec, tests, code, evaluation and review; resumes where it stopped |
| | `/status` | where the project stands: progress, who is on what, what needs attention, estimate |
| | `/status F03` | one feature in detail, with the steps of its journal |
| | `/status all` | every feature, one table per wave |
| | `/deliver F03` | with pull requests only, after your human check: records it and opens the pull request |
| | `/close-feature F03` | after your human check: records it, merges and cleans the branch. With pull requests: after the merge, marks it done and cleans the branch |
| **Decisions** | `/decide <what changed>` | a technical decision changed or is missing |
| | `/prd-writer refine` | the scope changed: features, criteria, open questions |
| | `/research F03` | a technical choice of a feature is still open |
| **Version** | `/release` | done features become a version: regression, changelog, tag |
| **Setup** | `/guideline` | write or update the project's coding guideline |

With a team on GitHub, `/feature F03` also claims F03 (the others see it in `/status`), asking for a feature someone else has shows who has it, and decisions that change someone else's work offer a notice to them.

## Short path

| | Command | When |
|---|---|---|
| **Start** | just say what you want | any request in your own words |
| | `/start-project` | the first time in a project |
| **Day to day** | `/build` | the next delivery of the plan |
| | `/build <change>` | a change or a bug |
| | `docs/progress.md` | each rule of the plan and whether it has a test |

## Not started

| Command | When |
|---|---|
| just say what you want | any request in your own words: the kit sizes it |
| `/start-project` | the same, explicitly |
