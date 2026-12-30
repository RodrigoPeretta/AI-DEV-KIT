---
name: kanban
description: "Opens the project panel in the browser, read-only: a summary (progress, by wave and person, what needs attention, recent activity), the kanban board (Waiting, Can start, Spec, Building, Human check, Done), a sortable feature table, token usage by feature and role, a timeline, every technical decision and ADR, and the technical debt. A click on a feature opens everything about it (PRD section, spec and rules, plan, contract, journal, evaluations, reviews, human checks, screenshots, tokens, debt, decisions, ADRs, commits, links to GitHub). One HTML file with the data inside, no server; computed by a script from the same status as /status. Use when the user runs /kanban or asks for a board, a kanban, a panel, a dashboard or a visual view of the features."
---

# Kanban (project panel)

Run the script and pass on its output:

```
node .claude/skills/kanban/scripts/kanban.mjs
```

It writes `docs/kanban.html` (kept out of git by the install: it changes every time and has the documents of every feature inside) and opens it in the default browser. The board is a snapshot: to see changes, run `/kanban` again and reload the page.

Say in one line where the file is and how many features are in each column (the script's second line). If the browser did not open, give the path to open by hand. Nothing else: do not describe the board in the chat.

- **Read-only.** The page changes nothing; the next step of a feature is shown as a command to copy (`/feature F07`), run here.
- **Where the data comes from.** The status is the one `/status` computes (`docs/prd_progress.json`, the claims on GitHub, the journals). The rest comes from each feature's folder in this working tree, or from its branch on the remote when someone else is building it: PRD sections, `spec.md` (rules `R…`, items `S…`), `plan.md`, `contract.md`, the latest journal, evaluation, review and human-check reports, the screenshots of the latest evaluation, the feature's rows in `docs/tech-debt.md`, the decision files whose front matter lists it, the ADRs its spec or plan cite, and its commits.
- **Pages.** Summary, Board, Features (a table that sorts by any column), Tokens, Timeline, Decisions, Debt. The person, wave and lane filters apply to the board, the table, the tokens and the timeline. On the board, the dependencies of a card light up on hover only when the user turns that on.
- **Summary.** Made for someone who manages the project: a one-line state from the rhythm (deliveries in the last 7 days against the pace before: steady, speeding up, slowing down, stopped; not enough data below 3 deliveries), the forecast end at that rhythm, deliveries over time with the projection, what needs attention (who must act, what waits for what), the critical path (the longest chain still to do) and what unblocks the most, recent deliveries, risks (open questions, debt scheduled for the features left), progress by wave and by person. An optional `deadline` (YYYY-MM-DD) in `docs/prd_progress.json` adds the comparison with the forecast; without it the page uses only the rhythm.
- **Tokens.** Read from each feature's `usage.json` (written by `/close-feature`, one entry per person: `scripts/usage.mjs`) and from the Claude Code transcripts on this machine (`~/.claude/projects/`), which also cover features still in progress. A message counts for a feature when its git branch is the feature's. Work done on another machine shows up once that person closes the feature. `node .claude/skills/kanban/scripts/usage.mjs` prints the same numbers in the terminal.
- **Links** go to GitHub when the remote is GitHub; otherwise to the local files.
- `--out=<file>` writes elsewhere; `--no-open` does not open the browser.

If the script fails, show the error and the likely cause (missing or invalid `docs/prd_progress.json`; a project on the short path has no features: `/status` shows its plan).
