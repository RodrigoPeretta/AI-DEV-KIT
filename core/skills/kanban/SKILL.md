---
name: kanban
description: "Opens every feature of the project on a kanban board in the browser, read-only: columns Waiting, Ready, Spec, Building, Human check, Done; hovering a card lights up what it depends on and what it frees; a click opens everything about the feature (PRD section, spec and rules, plan, contract, journal, evaluations, reviews, human checks, screenshots, technical debt, decisions, ADRs, commits, links to GitHub). One HTML file with the data inside, no server; computed by a script from the same status as /status. Use when the user runs /kanban or asks for a board, a kanban or a visual view of the features."
---

# Kanban

Run the script and pass on its output:

```
node .claude/skills/kanban/scripts/kanban.mjs
```

It writes `docs/kanban.html` (kept out of git by the install: it changes every time and has the documents of every feature inside) and opens it in the default browser. The board is a snapshot: to see changes, run `/kanban` again and reload the page.

Say in one line where the file is and how many features are in each column (the script's second line). If the browser did not open, give the path to open by hand. Nothing else: do not describe the board in the chat.

- **Read-only.** The page changes nothing; the next step of a feature is shown as a command to copy (`/feature F07`), run here.
- **Where the data comes from.** The status is the one `/status` computes (`docs/prd_progress.json`, the claims on GitHub, the journals). The rest comes from each feature's folder in this working tree, or from its branch on the remote when someone else is building it: PRD sections, `spec.md` (rules `R…`, items `S…`), `plan.md`, `contract.md`, the latest journal, evaluation, review and human-check reports, the screenshots of the latest evaluation, the feature's rows in `docs/tech-debt.md`, the decision files whose front matter lists it, the ADRs its spec or plan cite, and its commits.
- **Links** go to GitHub when the remote is GitHub; otherwise to the local files.
- `--out=<file>` writes elsewhere; `--no-open` does not open the browser.

If the script fails, show the error and the likely cause (missing or invalid `docs/prd_progress.json`; a project on the short path has no features: `/status` shows its plan).
