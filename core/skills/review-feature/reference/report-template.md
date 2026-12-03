# Review report template

File: `<feature-folder>/review-report-<ISO-timestamp>.md`

```markdown
# Review: F<ID> <Feature Name>

**Run:** <ts>   **Scope:** full | fix-diff (cycle <N>)   **Base:** <sha>   **Head:** <sha>
**Dimensions:** code, architecture, security, tests-scope
**Verdict:** clean | changes-requested | incomplete

## Blocking (fixer, this cycle)

| ID | Severity | Dimension | File:line | Title | Skeptic |
|----|----------|-----------|-----------|-------|---------|
| R-SEC-01 | CRITICAL | security | src/app/api/tasks/[id]/route.ts:42 | Task update does not check ownership | confirmed |

### R-SEC-01: Task update does not check ownership
- **Evidence:** ...
- **Proof:** ...
- **Fix:** ...
- **Skeptic:** confirmed. <reasoning>

## Fix now (small, in the diff; fixer, same cycle)

| ID | Severity | Dimension | File:line | Title | Fix |
|----|----------|-----------|-----------|-------|-----|

## Debt (goes to docs/tech-debt.md)

| ID | Severity | Dimension | File:line | Title | Why not now |
|----|----------|-----------|-----------|-------|-------------|

## Refuted (transparency)

| ID | Title | Why refuted |
|----|-------|-------------|

## Dimensions

| Dimension | Status | Findings (C/H/M/L) |
|-----------|--------|--------------------|
| code | ok | 0/0/1/2 |
```

"Verdict: clean" means no blocking and no fix-now findings remain. Debt does not block.
