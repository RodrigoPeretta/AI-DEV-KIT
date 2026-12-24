# Eval report template

File: `<feature-folder>/eval-report-<ts>.md`

```markdown
# Evaluation: F<ID> <Feature name>

**Run:** <ts>   **Scope:** full | items:<IDs>   **Status:** clean | fail | pending | aborted | scoped-pass | scoped-fail
**Commit:** <sha>   **Environment:** <URL>

## Gates
| Gate | Command | Result |
|---|---|---|
| check | `npm run check` | ✓ exit 0 |

## Coverage
| Requirement | Source | Items | Result |
|---|---|---|---|
| User can log in with valid credentials | PRD | API-LOGIN-01, UI-LOGIN-01 | ✓ |
| Time zone select is searchable | spec 3.2 | UI-ACCOUNT-04 | ✗ |

### Coverage gaps (spec requirements with no item and no reason)
- spec 3.2: ...

## Items
| ID | Result | Note |
|---|---|---|
| API-LOGIN-01 | PASS | |
| UI-ACCOUNT-04 | FAIL | native select, no search box |
| UI-ACCOUNT-07 | MANUAL | subjective: human check |

### UI-ACCOUNT-04: time zone select is searchable — FAIL
- given: ... / when: ...
- then "typing filters the options": expected a filtered list; observed a native <select> with no text input
- Evidence: screenshot `eval-screenshots-<ts>/UI-ACCOUNT-04.png`, DOM excerpt `<select name="tz">`
- Cause: the component is a native select

## Items needing the human
- MANUAL: UI-ACCOUNT-07 (visual identity)
- Interpreted (`*`): E2E-SIGNUP-01 — "interpreted as: ..."

## Visual observations (do not fail the run)
- Order list, filters: the date filter and the status filter are not aligned on one edge (rule 6)
```

The chat summary repeats only the header, the failed and `⊘` requirements, the failed items with their cause, the coverage gaps and the report path.
