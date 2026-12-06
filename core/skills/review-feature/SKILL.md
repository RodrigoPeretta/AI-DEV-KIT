---
name: review-feature
description: "Multi-dimension code review of a PRD feature's diff (code, architecture, security, tests and scope): one isolated reviewer per dimension, a fixed finding schema with severity, fix size and evidence, a skeptic that tries to refute every CRITICAL/HIGH finding, and routing of each finding to blocking, fix-now or debt. Supports a full review and a re-review limited to a fix diff. Runs inside implement-and-evaluate; can be invoked directly ('/review-feature F02'). Do NOT use to check behavior against the contract (evaluator) or for a review outside the kit's feature flow."
---

# Review Feature

The evaluator checks **behavior** against the contract; this skill checks the **code** that produces it.

References: `reference/finding-schema.md` (schema and severity policy), `reference/report-template.md`, `reference/dimensions/<name>.md`.

## Modes

| Input | Mode | Who runs it |
|---|---|---|
| `F<ID>` [`scope=full`] | **orchestrate**: the whole review over the feature diff | The main conversation (the user, or `implement-and-evaluate`) |
| `F<ID> scope=fix-diff base=<sha> dimensions=<list>` | **orchestrate**, re-review of a fix cycle | `implement-and-evaluate` |
| `dimension=<name> feature=F<ID> base=<ref> [head=<ref>]` | **dimension**: one reviewer, returns findings JSON | A `reviewer` sub-agent |
| `verify=<finding JSON> feature=F<ID> base=<ref>` | **verify**: one skeptic, returns a verdict JSON | A `reviewer` sub-agent |

The fan-out (one reviewer per dimension, one skeptic per serious finding) is always done by whoever runs in the main conversation, so every reviewer is visible and the parallelism stays under control. The `reviewer` agent has no Agent tool.

## Orchestrate

### 1. Scope

- `scope=full`: `base` = `git merge-base <integration branch> HEAD`; the review covers `git diff <base>...HEAD`.
- `scope=fix-diff`: `base` = the commit before the fix cycle; the review covers only the fix commits, with the dimensions given (normally the ones that raised the findings being fixed).
- Empty diff: verdict `clean`.

### 2. Gates first

If the caller has not just run the fast gate, run it. Red gates stop the review (`gates-red`): what a gate catches is not a reviewer's job.

### 3. Dimensions (full scope)

| Diff | Dimensions |
|---|---|
| Up to 3 source files, no new dependency, no new route, API, event or schema | `code`, `tests-scope` |
| Anything larger | `code`, `architecture`, `tests-scope` |

Add `security` whenever the diff touches a security trigger (see `reference/dimensions/security.md`: auth and sessions, user input, queries, file paths, external calls, crypto, secrets, authorization), whatever the size. State the chosen dimensions in one line.

### 4. Fan-out

Dispatch one `reviewer` agent per dimension, **all in one message** (parallel), each with a descriptive name (`Review F01 — security`):

```
Invoke the `review-feature` skill with: dimension=<name> feature=F<ID> base=<sha> head=<sha>.
Return ONLY the fenced JSON block the skill specifies.
```

**Fail closed:** a reviewer that errors or returns invalid JSON makes the review `incomplete`. A missing dimension is never clean.

### 5. Merge and deduplicate

Same file, overlapping lines, same problem: keep one finding, with the highest severity and the best evidence. Keep ID numbering continuous with earlier review reports of the feature.

### 6. Skeptic

For each CRITICAL or HIGH finding, dispatch one `reviewer` in verify mode, in parallel (`Verify R-SEC-01`). The skeptic tries to refute the finding against the actual code and returns `confirmed`, `refuted` or `uncertain`.
- `refuted`: listed for transparency only.
- `uncertain` CRITICAL in security: treated as confirmed (security fails closed).
- Other `uncertain`: downgraded to MEDIUM, with "verify manually".

### 7. Route

Apply the severity policy in `reference/finding-schema.md`:
- **blocking**: confirmed CRITICAL/HIGH;
- **fix-now**: MEDIUM/LOW, small and in the diff;
- **debt**: the rest.

In `fix-diff` scope, the stopping rule applies: a new finding enters the cycle only if it is in the diff and at least MEDIUM.

Verdict: `clean` (no blocking, no fix-now), `changes-requested`, `incomplete` or `gates-red`.

### 8. Persist

Write `<feature-folder>/review-report-<ts>.md` (`reference/report-template.md`) and return:

```json
{ "verdict": "clean | changes-requested | incomplete | gates-red",
  "report_path": "<path>",
  "scope": "full | fix-diff",
  "dimensions": ["code", "security"],
  "blocking": [{ "id": "R-SEC-01", "dimension": "security", "title": "..." }],
  "fix_now": [{ "id": "R-CODE-02", "dimension": "code", "title": "..." }],
  "debt": [{ "id": "R-TEST-01", "severity": "MEDIUM", "title": "...", "why_not_now": "..." }],
  "refuted": ["R-ARCH-02"] }
```

## Dimension mode

1. Read `reference/dimensions/<name>.md`.
2. Read the diff (`git diff <base>...<head>`), then only the context needed to judge it: touched files, `spec.md`, the project guideline (`.claude/skills/project-guideline/SKILL.md`), the decisions in force (`docs/decisions/`, the files whose `features` list names the feature or `project`) and `AGENTS.md`.
3. Report only problems **introduced or worsened by the diff**. At most one dangerous problem outside it, as LOW with `pre_existing: true`.
4. Every finding follows `reference/finding-schema.md`, including `fix_size` and `in_diff`. CRITICAL/HIGH need `proof` anchored in the code; without it, downgrade to MEDIUM.
5. Do not report what the gates enforce (format, lint rules, type errors).
6. Return only the JSON. No findings: `{"dimension": "<name>", "findings": []}`.

## Verify mode

1. Read the finding, the cited lines and the code the claim depends on.
2. Try hard to refute it: the code is not there; the input is validated upstream; the path cannot be reached; the framework already protects it; a decided TD accepted this trade-off.
3. Return `{"id": "...", "verdict": "confirmed | refuted | uncertain", "confidence": 0.0-1.0, "reasoning": "<one paragraph>"}`. When the code does not settle it, answer `uncertain`.

## Rules

- Review the feature's diff (or the fix diff), not the whole repository.
- Code that follows a decided TD you dislike is not a finding (at most a LOW pointing to `/decide`). Code that **contradicts** a decided TD is an architecture finding (HIGH).
- Never edit anything. The fixer fixes; this skill reports.
- Precision over recall: a short list of real problems beats a long list of opinions.
