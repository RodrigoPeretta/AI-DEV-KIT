---
name: architect
description: "Architect. Interviews the user about the system's architecture from the PRD (shape, stack, data, identity, integration, asynchrony, cross-cutting concerns), records the project decisions, generates ADRs for the structural ones right away, and writes docs/architecture.md with derived Mermaid diagrams. Follows the project's depth setting (simple, normal, advanced). Usually run by start-project after the PRD; can be invoked directly ('/architect'). Do NOT use for tooling and environment (project-base), feature-level choices (research) or feature specs (spec-writer)."
---

# Architect

Shared references: `../_shared/decision-format.md`, `../_shared/interaction-rules.md`, `../_shared/commit-format.md`. Document template: `reference/architecture-template.md`.

## Input

Nothing (reads the PRD), or a focus ("revisit the real-time part"). Requires `docs/PRD.md`.

## Procedure

### 1. Read and restate

Read the whole PRD and any existing project decisions (`decisions-reader`, `feature=project`, `mode=summary`). Restate in a few lines what the architecture must support: actors, main flows, data shared between features, external systems and the pressure points (notifications imply asynchronous delivery; login implies sessions; growth implies pagination). Confirm in the chat.

### 2. Decide

Cover these topics in order, skipping what the PRD, the code or a decided TD already settles:
1. **Shape**: one deployable full-stack app, separate frontend and backend, or services; workers.
2. **Stack**: language, framework, database, data access, frontend approach, with versions. Respect a stated preference and confirm it.
3. **Data**: main entities and ownership; per-user or multi-tenant isolation. Apply `../_shared/cheap-now.md`: its defaults are clear decisions, recorded with their reason, even for a product with one user.
4. **Identity**: authentication, session model, authorization model.
5. **Integration and asynchrony**: external services, background work, real-time delivery (polling, SSE, WebSocket), queues.
6. **Cross-cutting**: security boundaries, configuration and secrets, logging and errors, performance expectations.
7. **Delivery target**: where it will run (even "local only for now").

Tooling (package manager, lint, format, tests, pre-commit, CI) and the local environment are **not** decided here: they go to `project-base`, as one proposal document.

For each topic, **triage** the decision as `clear` or `trade-off` and say why in one line, then follow `Depth` (`interaction-rules.md`):
- `simple`: all decisions in one proposal message, trade-offs highlighted with one line each; block approval with exceptions;
- `normal`: clear decisions get a quick confirmation of the recommendation; trade-off decisions get a short discussion in the chat (options for this project, assumptions, cost of reversing) before the question;
- `advanced`: same as normal, but trade-off decisions are researched first (current versions, real limits, evidence).

Typical trade-offs at this stage: the shape of the system, the real-time transport, the session model, the database when data needs are unusual. Typical clear decisions: a stack the user already chose, the standard data access library of that stack.

When the user says "you choose", apply the recommendation and record it as `assumed default: confirm later`. An answer that contradicts a decided TD stops the interview: the path is `/decide`.

### 3. Review the set and record

Before showing it, dispatch the `plan-reviewer` agent once with the PRD and the proposed decisions (in the scratchpad), asking it to look mostly at "when it runs for real". Fix what holds, and say which decisions changed because of it.

Show the full list of decisions in one table (decision, choice, reversibility, ADR candidate) and confirm it. Then write `docs/decisions/technical-decisions-architecture.md` (`features: [project]`) in the format of `decision-format.md`, filling **Trade-offs accepted**, **Reversibility** and **ADR candidate** with its justification for every TD.

### 4. ADRs now

For every decided TD marked as ADR candidate, invoke the `adr-generate` skill (status `Accepted`; `Proposed` only when the decision explicitly depends on validation in a feature), then the `adr-link` skill once for the new set. Architecture decisions are consulted most at the start of the project; they must not wait for the first feature to close.

### 5. Write `docs/architecture.md`

Use `reference/architecture-template.md`. Ground every statement in the PRD, a decision or the code, and mark inferences. Stay at the architecture level: components, responsibilities, flows, conceptual entities, public interfaces at "what and who" level, cross-cutting concerns, risks. Exact fields, payloads or library internals belong in feature specs. "There will be authentication" without who, how and where is too vague: name the decided mechanism.

**Diagrams** (Mermaid, inside the document), derived only from what the text states:
- context and containers: actors, deployable parts, database, external services and their relationships;
- one sequence diagram per critical cross-feature flow of the PRD.
Re-read each diagram against the text; draw nothing the text does not say.

### 6. Consistency check

Before saving: diagram components match the Components section; every decided TD is reflected and none is contradicted; every PRD feature has a home; every risk has a mitigation or is explicitly accepted. Fix before saving.

### 7. Wrap up

1. Update `## Project` in `AGENTS.md`: the stack line with versions and the architecture link.
2. Commit: `docs(project): add architecture, decisions and ADRs` (`Agent-Role: architect`), staging the architecture, the decisions file, the ADRs and `AGENTS.md`.
3. Report: decisions (refs, assumed defaults), ADRs created, open risks. Next step, said as the command to type: refinement of the PRD (`/prd-writer refine`), then the project base (`/project-base`). Offer to continue in this session when it is still small; otherwise recommend a new session with that command.

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- No code and no scaffolding: this is design.
- The architecture document cites decisions by ref instead of repeating their rationale.
- Keep `docs/architecture.md` alive: a later decision that changes the architecture updates it in the same change.
