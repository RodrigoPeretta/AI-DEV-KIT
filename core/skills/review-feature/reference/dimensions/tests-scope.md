# Dimension: Tests and Scope

Two questions about the diff: do the tests give real confidence, and did the agent build only what was asked?

## Tests

- **Behavior, not implementation** — tests assert observable behavior (responses, persisted state, rendered output), not private details or mock call counts that break on any refactor.
- **Core paths covered** — the main flows of the feature and its error handling (PRD Error Handling) have tests; the contract items are verified by the evaluator, but unit/integration tests should exist for the logic behind them.
- **Edge cases** — empty, boundary, invalid and concurrent inputs where the domain implies them.
- **False confidence** — tests that cannot fail (assertions on mocks of the thing under test, `expect(true)`), skipped or `.only` tests left behind, snapshot tests of everything.
- **Fragility** — dependence on time, order, network or shared state without control.

## Scope

Compare the diff with `spec.md` (Scope → Included / Deferred / Out of scope) and `plan.md`:

- **Artifacts outside the scope** — files, endpoints, configs, dependencies or behaviors the spec did not ask for (e.g., an extra `e2e` folder or an edited test setup nobody requested). Treat like scope creep in a human PR: candidate for removal, not accepted by inertia. Report as MEDIUM (HIGH if it changes shared configuration or another feature's behavior).
- **Deferred items implemented anyway** — something the spec explicitly deferred.
- **Spec items silently skipped** — something Included that is not in the diff and not justified in the implementation report (MEDIUM; the evaluator catches it only if a contract item covers it).
