---
name: research
description: "Researches the open technical choices of a PRD feature (or of the whole project), presents real options with pros and cons for this project, recommends one, decides with the user and records the decisions in docs/decisions/ (with reversibility and ADR candidate), generating ADRs for the structural ones. Follows the depth setting. Use before spec-writer when a feature has an open technical choice ('/research F03'), or for a project-wide question ('/research project \"background jobs\"'). Do NOT use to change a decided TD (decide) or for architecture-level decisions at project start (architect)."
---

# Research

Shared references: `../_shared/decision-format.md`, `../_shared/interaction-rules.md`.

## Input

`F<ID>` (or feature name), or `project "<question>"`. Optional: a focus ("only the file storage choice").

## Procedure

### 1. Context

Read the feature in the PRD (capabilities, experience, errors, criteria, dependencies), `docs/architecture.md`, `AGENTS.md`, and the decisions in force (`decisions-reader`, `feature=<ID>`, `mode=detail`). Look at the code when it exists: what is already installed and used shapes the options.

### 2. Find the open decisions

A technical decision belongs here when **all** hold:
- the feature (or the question) cannot be built without choosing;
- there are at least two reasonable options with different consequences;
- no decided TD already answers it;
- it is not an implementation detail the developer can settle locally (naming, a helper's shape). Those are rulings, not TDs.

List the open decisions in a visible message (one line each, with why it is open) and confirm the list before researching. If there are none, say so and point to `spec-writer`.

### 3. Research the options

For each decision, two to four real options. Check current, stable versions and how each option fits the decided stack (official docs, release notes; note what you could not verify). For each option: how it works in a sentence or two, pros and cons **for this project**, and the cost of changing it later. Recommend one with a one-sentence reason grounded in this project.

### 4. Write the document

`docs/decisions/technical-decisions-<slug>.md` in the format of `decision-format.md`, `features: [F<ID>]` (or `[project]`), `status: pending`. Fill Trade-offs accepted, Reversibility and ADR candidate (with the criteria that hold). If a decision replaces an earlier TD, list it in `supersedes`.

### 5. Decide with the user

Triage each decision as `clear` or `trade-off` (`interaction-rules.md`) and follow the depth setting:
- `simple`: one message with every decision and its recommendation, trade-offs highlighted; approval in a block with exceptions;
- `normal`: clear decisions as quick questions (`AskUserQuestion` with the recommendation first, up to four per call); trade-off decisions discussed in the chat first, then asked;
- `advanced`: as normal, with the trade-off decisions backed by the research evidence of step 3.

"Decide later" keeps the TD `_pending_`. For each answer, fill `**Decision:**` (and `**Libraries:**` with version ranges compatible with the project's manifest) and update the Summary table. When every TD is decided, set `status: decided`. For superseded TDs, add the superseded marker to the old TD (never delete it).

### 6. ADRs and commit

For each decided ADR candidate, invoke the `adr-generate` skill (`Accepted`, or `Proposed` if the decision depends on validation in this feature), then `adr-link`. Commit: `docs(F<ID>): record technical decisions for <topic>` (`Agent-Role: architect`).

Report: decisions taken, still pending, ADRs created. Next step: `spec-writer F<ID>` (or continue `/feature`).

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- Recommend; the user decides.
- Options must be real for this project; no padding with options nobody would choose.
- Never edit a decided TD's decision here. Changes to decided TDs go through `/decide`.
