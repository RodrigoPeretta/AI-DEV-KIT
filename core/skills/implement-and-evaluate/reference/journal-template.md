# Orchestration journal template

File: `<feature-folder>/orchestration-<ts>.md`, created by `scripts/journal.mjs new`, which also writes each step row (`start`, `end`); headings follow the documents language (`Etapas`, `Registro`... in Portuguese). The **status panel** at the top is rewritten every time the run changes step; the log below only grows.

```markdown
# Orchestration: F<ID> <Feature name>

<!-- STATUS PANEL: rewritten at every step change -->
| | |
|---|---|
| **Now** | Step 5, fix cycle 2: fixer running (R-SEC-02, R-CODE-02) |
| **Branch** | f01-account-login (from develop @ <sha>) |
| **Cycle** | 2 of 3 · lane: fast |
| **Contract** | 34/34 last full run · scoped run pending |
| **Review** | blocking 0 · fix-now 2 · debt 1 |
| **Started** | 2026-12-03T13:02Z · active 1h12m · waiting for human 0m |
<!-- /STATUS PANEL -->

## Steps
| Step | Role / agent | Result | Time | Tokens |
|---|---|---|---|---|
| 1 Preflight | orchestrator | branch created, docs committed, baseline gate green | 1m | - |
| 2 Tests | tester (`Tester F01 — failing tests`) | 61 tests, red for the right reason, commit c731975 | 9m | 106k |
| 3 Implement | developer | 4 phases, fast gate and feature tests green | 48m | 196k |
| 4 Verify | evaluator + 2 reviewers + 1 skeptic | contract 34/34; R-SEC-01 blocking | 25m | 420k |
| 5 Fix 1 | fixer, fast lane | R-SEC-01 fixed; scoped eval pass; security re-review clean | 9m | 140k |

## Log
- 13:02 preflight: on develop, created f01-account-login, committed spec/plan/contract (a1b2c3d)
- 13:03 baseline: check:fast exit 0
- ...

## Investigations
| What | Started | How it ended |
|---|---|---|
| Login page reload loop | 14:40 | stale .next cache after dependency install; fixed by env reset; gotcha proposed |

## Discrepancies and fallbacks
- (role return block vs git, agent type fallbacks, retried dispatches)
```

**Time** is computed by `journal.mjs end` from the step's start line. It separates active work from waiting for the human (permission prompts, questions). Take tokens and duration from each sub-agent's result when the harness reports them: pass the raw total (`--tokens=245312`) or several joined by `+` for a step with more agents (`--tokens=49123+168000`); `journal.mjs` writes one format (`245k`, `217k`). The full count of a feature, the orchestrator included, comes from the transcripts at close (`usage.json`, written by `/close-feature`).
