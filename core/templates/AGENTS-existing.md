<!-- ai-dev-kit:begin (managed by the installer; write your own instructions outside) -->
## Workflow (ai-dev-kit)

- **Any request to build, change, fix or continue, in any words: the `request` skill first.** It works out the situation without asking.
- How this project works, its patterns and where to be careful: `docs/architecture.md`, when it exists.
- Business rules are numbered in `docs/rules.md`, and the number is in the name of their tests: never erase or bend one to make a change fit. Ask.
- Change only what was asked, in the style of the code around it. This project's own instructions and conventions win over the kit's.
- Done means verified: run `node .claude/check.mjs` (the pull request runs the same) and show the evidence.
- Each change is recorded in `docs/changes/`. Documents and decisions live in `docs/`.
- Do not change `.claude/` or existing quality gates (git hooks, CI): a hook blocks it. Ask the human.
- Agent commits follow the style of this project's history, plus the trailers `Agent-Role` and `Assisted-by`. Never `--no-verify`, never rewrite history.
<!-- ai-dev-kit:end -->
