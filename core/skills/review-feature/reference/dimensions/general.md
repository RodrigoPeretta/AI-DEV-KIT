# Dimension: General

One reviewer, three passes over the same diff. Read the three checklists in this folder and apply them in order:

1. `tests-scope.md`: do the tests prove the behavior, and was only what was asked built? Start here: it needs the spec fresh.
2. `code.md`: is the code correct and does it follow the project guideline?
3. `architecture.md`: does it respect the decisions and the layers?

Give each finding the ID prefix of the checklist it came from (`R-TEST`, `R-SCOPE`, `R-CODE`, `R-ARCH`). Security has its own reviewer when the diff calls for it; if you see a security problem anyway, report it as `R-SEC`.
