---
name: adr-generate
description: "Writes an Architecture Decision Record in docs/adrs/ from a decided technical decision (TD): context, decision, options considered, consequences, links back to the TD. Creates (Accepted or Proposed), amends or supersedes ADRs, and records the ADR link in the TD. Invoked by architect, research, decide and close-feature; can be invoked directly ('/adr-generate architecture/TD-02'). Do NOT use for decisions that are not ADR candidates, or to link ADRs to each other (adr-link)."
---

# ADR Generate

Template: `reference/adr-template.md`. Decision format: `../_shared/decision-format.md`.

## Input

- `<slug>/TD-NN` [`status=Accepted|Proposed`]: create from a TD (default `Accepted`).
- `promote ADR-NNNN`: `Proposed` → `Accepted`, adding the consequences observed (used by `close-feature`).
- `amend ADR-NNNN "<what changed>"`: a revision that changes what the ADR states.
- `<new slug>/TD-NN supersedes=ADR-NNNN`: a new ADR replacing an old one.

## Procedure

### Create

1. Read the TD in full (options, recommendation, decision, libraries, trade-offs, reversibility) and what it depends on. Read `docs/architecture.md` for context. Stop if the TD is not decided.
2. Next number: the highest `docs/adrs/ADR-NNNN-*.md` plus one, four digits.
3. Write `docs/adrs/ADR-NNNN-<slug>.md` from the template, in the document language:
   - **Context** explains the forces (requirements, constraints, the problem) without arguing for the answer;
   - **Decision** states what was chosen in one or two sentences, in active voice ("We use ...");
   - **Options considered** lists each real option with its main reason for and against, and why it lost;
   - **Consequences** are concrete: what becomes easier, what becomes harder, what we must now do, what we accepted (from **Trade-offs accepted**) and how hard it is to reverse.
   Keep it short: an ADR is read in two minutes.
4. Add `**ADR:** ADR-NNNN (docs/adrs/ADR-NNNN-<slug>.md)` below the TD's `**Decision:**` line.

### Promote

Set `Status: Accepted` and the date, and add under Consequences a line "Observed in F<ID>: <what the implementation confirmed or revealed>". If the implementation contradicted the decision, do not promote: tell the caller a supersede is needed.

### Amend

Never rewrite the decision. Add a dated entry under `## Amendments` with what changed and why, and update the TD's Revisions if not already done.

### Supersede

Create the new ADR with `Supersedes: ADR-NNNN`. In the old ADR, set `Status: Superseded by ADR-MMMM` and leave everything else untouched.

## Rules

- One decision per ADR.
- An ADR records why. The how lives in specs and code.
- History is append-only: accepted ADRs are never rewritten.
