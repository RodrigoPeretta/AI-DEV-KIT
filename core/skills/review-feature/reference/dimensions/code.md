# Dimension: Code

Is the code introduced by this diff correct, clear and maintainable? (Formatting, lint and type errors are the gates' job — do not report them.)

Check:

- **Correctness in plausible paths** — off-by-one, null/undefined not handled, wrong condition, race in async code, unawaited promises, wrong status/return in an error branch.
- **Error handling** — errors swallowed silently, generic catch that hides the cause, error messages leaking internals to the user, inconsistent error shape vs. the project's convention.
- **Duplication** — logic copied instead of reused (especially from code that already exists in the project).
- **Complexity** — functions doing several things, deep nesting, long parameter lists, hard-to-follow control flow.
- **Naming** — names that mislead or do not describe intent; names that differ from the domain vocabulary in the PRD/spec.
- **Dead code** — unused functions, branches, exports, leftover experiments (the gates may run Knip; report only what they miss).
- **Data handling** — N+1 queries, loading far more than needed, missing pagination where the PRD implies growth.

Severity guide: a real bug in a core flow → HIGH (CRITICAL if it loses data); maintainability with clear cost → MEDIUM; cosmetic → LOW.
