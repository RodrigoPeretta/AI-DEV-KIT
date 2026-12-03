# PRD format (shared reference)

`docs/PRD.md`, written by `prd-writer`, refined by `prd-writer refine`. Feature IDs (`F00`, `F01`...) are permanent: refining never renumbers, and a removed feature keeps its ID marked as dropped.

```markdown
# PRD: <Product name>

## 1. Summary
<What the product is and for whom, in a short paragraph.>

## 2. Problem and opportunity

## 3. Users
<Primary users and what they need; behavioral profile when it matters.>

## 4. Goals and success measures
<What the product must achieve for its users, and how we will know: a measure or an observable outcome per goal.>

## 5. Features

### F00. Project base
Repository tooling, local environment, quality gates and test infrastructure, as approved in
`docs/project-base-proposal.md`. Every product feature depends on it.

### F01. <Name>
**Story:** As a <user>, I want <capability> so that <benefit>.
**Capabilities:** <rules, limits, formats>.
**Experience:** <the main flow, step by step>.
**Errors:** <the error cases that matter> (critical features only).
**Provides:** <what later features use from this one> (when something does).

## 6. Out of scope
<What this version will not do, explicitly.>

## 7. Dependencies and waves

| ID | Feature | Priority | Depends on |
|----|---------|----------|------------|
| F00 | Project base | 1 | — |
| F01 | <name> | 1 | F00 |

- **Waves:** features in the same wave can be built in parallel; a wave starts when the earlier waves are done.
  - Wave 0: F00
  - Wave 1: F01, F03
- **Priority:** 1 essential, 2 important, 3 desirable.
- A dependency is **functional** (needs what the other feature provides). The project base is F00, never a product feature: no product feature is marked as "foundation".

## 8. Acceptance criteria

### F01. <Name>
- <observable criterion>
- <observable criterion>

### Cross-feature
- <criteria that only hold when several features work together; owned by the last of them>

## 9. Release plan

| Milestone | Goal | Features | Version |
|-----------|------|----------|---------|
| MVP | <the smallest version that already delivers the core value> | F00, F01, F02 | v0.1.0 |
| <next> | <what it adds> | F03, F04 | v0.2.0 |

<Or a single milestone when the user chose to build the whole scope before the first version, with the reason.>

## 10. Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| <what could go wrong for the product: adoption, data, a dependency, a deadline> | high / medium / low | <what we do about it, or "accepted"> |

## 11. Roles (team or company projects only)

| Role | Who | Decides / validates |
|------|-----|---------------------|

## 12. Open questions

| # | Question | Affects | Must be answered by | Status |
|---|----------|---------|---------------------|--------|
| Q1 | <question> | F03 | wave 2 | open |

## 13. History
- YYYY-MM-DD: created.
- YYYY-MM-DD: refined after architecture: <what changed, or "skipped: no impact">.
```

## `docs/prd_progress.json`

Created together with the PRD, with every feature `pending` (schema in `feature-state.md`). Refining adds new features and updates names, waves and dependencies; it never resets the status of a feature that has started.

## Large products

When the product is large or still vague, detail only the first waves. Later features can stay as outlines (story and one line of scope, no acceptance criteria yet), marked `outline` in the feature heading (`### F07. Reports (outline)`). `spec-writer` refuses to write the spec of an outline feature, or of a feature with open questions due by its wave, and points to `prd-writer refine`.
