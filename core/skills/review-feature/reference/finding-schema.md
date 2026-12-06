# Finding schema

A reviewer returns exactly this JSON (one fenced block):

```json
{
  "dimension": "general | security",
  "reviewed": [
    { "file": "src/app/api/tasks/[id]/route.ts", "quote": "await updateTask(id, body);" }
  ],
  "findings": [
    {
      "id": "R-SEC-01",
      "title": "Task update does not check ownership",
      "severity": "CRITICAL | HIGH | MEDIUM | LOW",
      "file": "src/app/api/tasks/[id]/route.ts",
      "line": 42,
      "evidence": "the exact snippet or location that shows the problem",
      "proof": "why this is a real problem here (REQUIRED for CRITICAL/HIGH)",
      "fix": "concrete remediation",
      "fix_size": "small | large",
      "in_diff": true,
      "pre_existing": false
    }
  ]
}
```

- **reviewed**: one entry per changed file in the reviewer's scope. `quote` is one whole line the diff added or removed in that file, checked by a script.
- **id**: `R-<DIM>-NN` with `<DIM>` = `CODE`, `ARCH`, `SEC`, `TEST`, `SCOPE`. Numbers continue across review runs of the same feature (read the previous review reports), so an ID is never reused for a different problem.
- **severity**
  - **CRITICAL**: exploitable security flaw, data loss or corruption, broken core flow.
  - **HIGH**: real bug in a plausible path; contradiction of a decided TD or of the architecture; a pattern that later features will copy (architectural drift); tests that give false confidence on a core path.
  - **MEDIUM**: maintainability problem with a clear cost (duplication, wrong layer, confusing error handling), or a hardening gap with a plausible risk.
  - **LOW**: minor readability or style beyond what the linter enforces.
- **evidence**: never empty.
- **proof**: mandatory for CRITICAL/HIGH. Without proof, the reviewer itself downgrades the finding to MEDIUM.
- **fix_size**
  - **small**: local to this feature's files, no new decision, no schema or contract change, no shared configuration, roughly under 30 changed lines.
  - **large**: anything else.
- **in_diff**: `true` when the problem is in lines this feature (or this fix cycle) changed.
- **pre_existing**: `true` only for a dangerous problem outside the diff (at most one per reviewer, always LOW).

## Severity policy (applied by the orchestrator)

| Finding | Route |
|---|---|
| CRITICAL or HIGH, confirmed by the skeptic | **Blocking**: fixer, in this cycle |
| MEDIUM or LOW, `fix_size: small`, `in_diff: true` | **Fix now**: fixer, same cycle (clean-up pass) |
| MEDIUM or LOW, `fix_size: large` or `in_diff: false` | **Debt**: entry in `docs/tech-debt.md`, decided at close |
| `pre_existing: true` | **Debt** |

**Stopping rule for re-reviews.** After a fix cycle, reviewers look only at the fix diff. A new finding enters the cycle only if it is `in_diff: true` **and** at least MEDIUM. Everything else goes to debt. This keeps each cycle from producing an endless trail of smaller findings.

The orchestrator rejects a reviewer output that does not match this schema (the dimension becomes `failed` and the review `incomplete`).
