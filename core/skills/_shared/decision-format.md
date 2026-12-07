# Decision format (shared reference)

Technical decisions (TDs) are the project's memory. Once decided, they are constraints for every later step.

## Files

`docs/decisions/technical-decisions-<slug>.md`, one per topic. Short kebab-case slug, no numbers (`technical-decisions-auth.md`, `technical-decisions-project-base.md`). Never overwrite an existing file. If the slug is taken by another topic, pick a more specific one.

A TD is referenced as `<slug>/TD-NN` (for example `auth/TD-03`).

```markdown
---
features: [F02]            # PRD features this document serves; [project] = the whole project
status: pending            # pending | decided (decided when every TD in the file is decided)
date: YYYY-MM-DD
scope: "one line: what these decisions cover"
supersedes: []             # ["<slug>/TD-NN"] when this document replaces earlier TDs
---

# Technical decisions: <title>

## TD-01: <decision name>

**Layer:** backend | frontend | cross-layer | repository
**Driver:** <the PRD element or the problem that makes this decision necessary>
**Context:** <why it is needed now; which other TD it depends on>

**Options:**
- **A. <name>**: how it works (1–2 sentences). Pros: ... Cons: ...
- **B. <name>**: ...

**Recommendation:** <option>, because <one sentence grounded in this project>.
**Decision:** _pending_ | <option letter and name>
**Libraries:** <name@range, ...>        (when the option implies libraries)
**Trade-offs accepted:** <what we give up with this choice>
**Reversibility:** easy | moderate | hard, <why>
**ADR candidate:** yes | no, <which of the three criteria hold>

## Summary

| ID | Decision | Recommendation | Choice | Reversibility | ADR |
|----|----------|----------------|--------|---------------|-----|
| TD-01 | <name> | <option> | _pending_ | hard | yes |
```

## ADR candidates

A TD is an ADR candidate when all three hold:
1. **Structural**: it changes how the system is built or integrated.
2. **Needs explaining later**: someone will ask "why?" in six months.
3. **Expected to last**: not a spike or an experiment.

Most TDs are `no`. Candidates become ADRs **when they are decided** (`adr-generate`), as `Accepted`, or `Proposed` when they still depend on validation in the first feature that uses them.

## History is append-only

- **Revision** (same option, a parameter changes): `/decide` appends under the TD:
  ```markdown
  **Revisions:**
  - YYYY-MM-DD: <what changed>. Why: <reason>.
  ```
- **Supersede** (a different option, or a replacement): a new TD is recorded with `supersedes: [<slug>/TD-NN]`, and the old TD gets the line `<!-- status: superseded-by: <new-slug>/TD-NN -->` right below its heading. The old text is never deleted.
- **Promoted to ADR**: `adr-generate` adds `**ADR:** ADR-NNNN (docs/adrs/ADR-NNNN-<slug>.md)` below `**Decision:**`.

## Reading decisions

Skills in the main conversation load decisions through the `decisions-reader` agent (role sub-agents cannot dispatch it and read `docs/decisions/` directly) (`mode=summary` for a list, `mode=detail` for the full text), filtered by the feature, its dependency closure (from `prd_progress.json`) and `project`. Superseded TDs are skipped. Pending TDs are reported as open, never treated as decided.
