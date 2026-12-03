# Commit format (shared reference)

Every skill and role agent that commits follows this format. The `commit-msg` hook (`.claude/hooks/commit-msg.js`) rejects messages that break it. Read the hook's error, fix the message and commit again. Never use `--no-verify`.

## Shape

```
<type>(<scope>): <subject>

<body>

<trailers>
```

- **Language:** English, always, whatever the project's conversation and document language.
- **Header:** ASCII, at most 72 characters, imperative mood ("add", not "added"), no final period. The header describes the **outcome**, not the step ("add login lockout", not "step 3").
- **Type:** `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `build`, `ci`, `perf`, `style`, `revert`. A `!` after the scope (or a `BREAKING CHANGE:` trailer) marks a breaking change.
- **Scope (required):** the PRD feature ID (`F01`), `project` for work that belongs to no single feature, or `release` for release commits.
- **Body:** optional. Explain **why** and what changes for whoever uses the code. Wrap at 72 columns.

## Trailers

Trailers go in the last paragraph, one per line, as `Token: value`. Use only the ones that have a reader:

| Trailer | When | Who reads it |
|---|---|---|
| `Agent-Role: <role>` | **Every agent commit.** Roles: `analyst`, `architect`, `tester`, `developer`, `evaluator`, `reviewer`, `fixer`, `orchestrator`, `release` | Per-role metrics and audit |
| `Assisted-by: <agent>:<model>` | **Every agent commit**, e.g. `Assisted-by: Claude Code:claude-opus-5-5` | Transparency about AI use |
| `Finding: <id>[, <id>]` | Commits that fix review findings | Links the fix to the review report |
| `Ruling: <decision> - <why> - <cost if wrong>` | A decision taken during implementation that no TD covers | `close-feature` collects rulings and proposes TDs |
| `Human-check: approved by <name> on <date>` | Only in the feature merge, after the human check | Proof of the human gate |
| `Refs: <reference>` | Optional external reference (issue, ticket) | People |

Do not add `Co-Authored-By` for the AI. The kit's `settings.json` turns off Claude Code's automatic attribution, and `Assisted-by` takes its place. A human pair can still use `Co-authored-by`.

## Granularity

- One commit per plan phase (developer), per test batch (tester) and per fix cycle (fixer).
- The tester's tests are committed **before** the implementation, so the history shows red → green.
- Do not mix roles in one commit.

## Examples

```
test(F01): add failing tests for login and lockout

Unit: validation schemas and lockout rules. Integration: register,
authenticate, lockout against a disposable database.

Agent-Role: tester
Assisted-by: Claude Code:claude-opus-5-5
```

```
fix(F01): make login lockout counter atomic

Concurrent failed logins could bypass the five-attempt limit. The
failure is now recorded under a row lock in one transaction.

Finding: R-SEC-01
Ruling: row lock instead of atomic UPDATE - simpler to read - low, swap later
Agent-Role: fixer
Assisted-by: Claude Code:claude-opus-5-5
```

Feature merge (written by `close-feature`):

```
feat(F01): account and login

<2-3 sentence summary>

Verified criteria: <list>
Evidence: docs/F01-account-login/eval-report-<ts>.md, review-report-<ts>.md
Resolved findings: R-SEC-01 (security)
ADRs: ADR-0003
Risks and rollback: <...>

Human-check: approved by <name> on 2026-12-03
Agent-Role: orchestrator
Assisted-by: Claude Code:claude-opus-5-5
```
