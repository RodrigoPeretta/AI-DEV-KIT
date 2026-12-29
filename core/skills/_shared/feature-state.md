# Feature state and files (shared reference)

## Feature folder

Each PRD feature has a folder `docs/F<ID>-<slug>/`:

| File | Written by | Notes |
|---|---|---|
| `spec.md`, `plan.md`, `contract.md` | `spec-writer` | Read-only for every role in the cycle |
| `orchestration-<ts>.md` | orchestrator (`implement-and-evaluate`) | The run journal, with a live status panel at the top |
| `eval-report-<ts>.md`, `eval-screenshots-<ts>/` | evaluator | One per evaluator run |
| `review-report-<ts>.md` | orchestrator, from the reviewers' JSON | One per review run |
| `human-check-<ts>.md` | orchestrator writes the script; `close-feature` records the outcome | |

`<ts>` is an ISO-8601 UTC timestamp safe for file names: `2026-12-03T14-05-09Z`. Take it from `node .claude/skills/implement-and-evaluate/scripts/journal.mjs ts`, never write it by hand.

## `docs/prd_progress.json`

```json
{
  "schema_version": 2,
  "prd_path": "docs/PRD.md",
  "integration_branch": "develop",
  "features": {
    "F01": {
      "name": "Account and login",
      "slug": "account-login",
      "wave": 1,
      "depends_on": ["F00"],
      "status": "pending",
      "branch": null,
      "cycles": 0,
      "report_path": null,
      "failure_reason": null,
      "lane": null,
      "lane_reason": null,
      "started_at": null,
      "updated_at": null,
      "completed_at": null
    }
  }
}
```

`depends_on` is the only place a dependency counts: `status`, `feature` and the build read it, never the spec text. A dependency found while writing the spec is added here (`spec-writer`). `stubs` (optional, a list of IDs): dependencies the user chose to build against a stub of; they do not block.

**Statuses and who writes them**

| Status | Meaning | Written by |
|---|---|---|
| `pending` | Not started | `prd-writer` |
| `implementing` | Developer at work | developer (`implement-feature`) |
| `implemented` | All plan phases committed, gates green | developer |
| `verified` | Contract satisfied and no blocking or fix-now findings left; waiting for the human check | evaluator (clean run), confirmed by the orchestrator; in the light lane, the orchestrator after a green full gate, a green kit check and a clean review (`lane.md`) |
| `fail` | Contract failures, gate failure or unresolved blocking findings | evaluator or orchestrator |
| `merge-blocked` | Syncing with the integration branch produced conflicts that could not be resolved | orchestrator |
| `done` | Human check approved, merged into the integration branch | **only** `close-feature` |

**Rules**
- Touch only the target feature's entry. Never change top-level fields (except `integration_branch`, set by `start-project`).
- Write atomically: write `prd_progress.json.tmp`, then rename it over the original.
- Timestamps are RFC 3339 UTC.
- If the file is missing or unreadable, do not create it: record "progress not tracked" in your report and continue.

## `docs/tech-debt.md`

Non-blocking findings and accepted shortcuts live here, not inside a feature's spec, so later features and reviews see them.

```markdown
# Technical debt

| ID | Origin | Severity | What | Why not now | Status |
|----|--------|----------|------|-------------|--------|
| DEBT-001 | F01 review R-TEST-01 | MEDIUM | No E2E test opens the time zone select | Behavior verified by the evaluator; test only | open |
| DEBT-002 | F01 shortcut in src/server/auth/lockout.ts | LOW | Lockout window hard-coded to 15 min | Config module not in scope | open |
```

- IDs are sequential and never reused. `Status`: `open`, `scheduled (F0x)`, `resolved (<commit>)`, `accepted`.
- The orchestrator appends entries during the cycle; `close-feature` asks the human to confirm or schedule them.
