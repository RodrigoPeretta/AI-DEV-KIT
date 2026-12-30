---
name: decide
description: "Changes or completes the project's technical decisions from a free-text request: finds the TDs it touches, classifies it (revision of a decided TD, supersede, a new decision, or an answer to a pending TD), records it with append-only history, updates or supersedes ADRs, and reports which features are affected and what to redo. Use when something already decided has to change, or to finish pending TDs ('/decide \"switch notifications from SSE to polling\"', '/decide pending'). Do NOT use for a first round of feature research (research) or architecture at project start (architect)."
---

# Decide

Shared references: `../_shared/decision-format.md`, `../_shared/interaction-rules.md`, `../_shared/team.md`.

## Input

- `"<what changed>"` in free text; or
- `pending` (walk through every pending TD); or
- a TD reference (`auth/TD-03`) with what to change.

## Procedure

### 1. Triage

For free text, dispatch the `decisions-correlator` agent with the request. For `pending`, list pending TDs with `decisions-reader` (`feature=project`, `include-pending=true`, plus each feature with pending TDs).

Show the result in a visible message: matched TDs, the proposed classification of each, and the affected features with their status. If the classification is ambiguous, ask (one question, recommendation first).

### 2. Apply, by class

**Answers a pending TD.** Decide it like `research` step 5 (depth rules apply). Fill Decision and Libraries, update the Summary and the file status.

**Revision** (same option, a detail changes). Append under the TD:
```markdown
**Revisions:**
- YYYY-MM-DD: <what changed>. Why: <reason>.
```
Update Libraries if versions change. If the TD has an ADR and the revision changes something the ADR states, amend the ADR with `adr-generate` in amend mode.

**Supersede** (a different option or a replacement). Research the new decision like `research` steps 3 to 5, in the same topic file (as a new TD) or a new file, with `supersedes: [<slug>/TD-NN]`. Mark the old TD `<!-- status: superseded-by: <slug>/TD-NN -->`. If the old TD had an ADR, create the new ADR with `supersedes`, which marks the old ADR `Superseded`.

**New decision.** Run `research` for the feature (or `project`) the correlator named, limited to this decision.

### 3. Impact report

For each affected feature:
- `pending`: nothing to redo; the new decision applies when its spec is written.
- spec written, not implemented: the spec, plan and contract must be regenerated (`spec-writer F<ID>`).
- `implementing`, `implemented`, `verified`: a change request. The current cycle must be re-run after the spec is updated. Say which contract items are likely affected.
- `done`: the change becomes new work. Propose a new feature in the PRD (`prd-writer refine`) or an entry in `docs/tech-debt.md`, and let the user choose.

Update `docs/architecture.md` when the change is architectural.

**The others.** When the change affects another feature, the PRD or an open notice, offer the notice of `../_shared/team.md` in the same message, before the commit (`node .claude/skills/feature/scripts/team.mjs status --json` shows who claimed what and the open notices).

### 4. Commit

`docs(project): <revise|supersede|decide> <TD ref>: <short what>` (or the feature scope when the TD belongs to one feature), with `Agent-Role: architect`.

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- History is append-only: never delete or rewrite a decided TD or an accepted ADR.
- Never change code here. Code follows through the normal feature cycle.
- A change to a `done` feature is new work, never a silent edit.
