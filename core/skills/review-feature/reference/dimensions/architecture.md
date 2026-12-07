# Dimension: Architecture

Does the diff respect the decisions, the spec's structure and the project's layering — and will it age well?

Inputs: `spec.md` (Component Overview, Section 3 Technical Decisions), decisions in force (files in `docs/decisions/` for the feature, its dependencies and `project`), ADRs in `docs/adrs/`, `AGENTS.md` / `CLAUDE.md` conventions, the stack's best-practices skills.

Check:

- **Decisions** — code that contradicts a decided TD (different library, transport, storage, contract) → HIGH, cite the ref. Libraries installed in versions outside the TD's `**Libraries:**` range → MEDIUM.
- **Layering and boundaries** — UI calling persistence directly, business rules in route handlers or components, domain depending on infrastructure, cross-feature reach-ins instead of the declared Consumes/Provides contract.
- **Architectural drift** — a pattern introduced here that diverges from the established one and that the agent will replicate in later features (a DTO outside the pattern, a second way of doing the same thing). Report as HIGH when it sets a new precedent on a core path; it is cheaper to stop now than after three features copy it.
- **Components** — a new UI component where a base one fits, a base component copied instead of extended, a feature-specific rule put inside a base component → MEDIUM.
- **Coupling** — new dependencies on unstable or concrete modules where an abstraction exists; circular dependencies; a module that now "knows too much".
- **Contracts** — API/event shapes that leak internals, inconsistent with other endpoints, or that will be hard to evolve.
- **Configuration** — env access scattered instead of through the project's config module; magic values that belong in config.

Do not re-litigate decisions: following a decided TD you would not have chosen is not a finding (at most LOW pointing to `/decide`).
