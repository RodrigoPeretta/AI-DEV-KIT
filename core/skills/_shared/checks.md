# Where checks live (shared reference)

Doing it right the first time is cheaper than checking it. Prefer, in this order: **a good example or a ready component** to copy; **a rule in the guideline** the writer reads; **a deterministic check**; **a review by a model**.

Each rule is checked in **one** place, the cheapest that works:

| Moment | What is checked here | Budget | Model? |
|---|---|---|---|
| On edit | Type errors in the edited file | seconds | no |
| On commit (`check:commit`) | Production code: types or build, architecture rules. All files: lint, format, commit message | about 15 s | no |
| End of the implementation and of each fix (`check:fast` and the tests of what changed) | The above on everything, plus dead code, plus the tests of the feature and of the changed files | a few minutes | no |
| Before the evaluation, after the sync | **Full gate, once**: `node .claude/check.mjs` (the project's gate steps from `check.json`, plus secrets, dependencies and business rules) | minutes | no |
| Feature verification | Contract and review; the gate result of the commit is reused (`gate-ok`) | minutes | yes |
| Final state of the branch | **CI on the branch**: the full gate on a clean runner | minutes | no |
| Merge | Nothing again when the merge result has the same code as the tested branch; otherwise the full gate on the merge result | minutes | no |
| Release | Full gate from a clean environment | minutes | only with `deep` |

- **What a tool enforces, a model does not check again.** Reviewers judge what needs judgment.
- **A result is valid for its code.** A gate that passed on a commit, with a clean tree, is not run again while nothing but documents changed (`docs/` and the Markdown files at the root, except the files a check reads: `docs/rules.md`, `docs/plan.md`, `docs/architecture.md`). A CI run counts like a local one: the delivery, the pull request and the merge reuse it. `check.mjs --ci` does this by itself in GitHub Actions (it needs `GH_TOKEN` and `checks: read`).
- **The full gate runs twice per feature, not at every step**: locally after the sync (its sha is the gate sha the evaluator reuses) and in CI on the final commit. While building and fixing, the fast gate and the tests of what changed are enough; what they miss, the CI run catches, at the price of one more cycle now and then instead of a fixed price in every feature.
- **`check.mjs` lines with `!` are information, not a block.** New or changed business rules are listed for the review to read; there is nothing to accept. `--accept` only records problems that already existed when the check was adopted, it is for people, and an agent never asks for it because of new rules or a new check (a new check is added with `--update`, or listed in `ignored`).
- **One command for the full gate.** `check` and then `node .claude/check.mjs` on the same commit runs every test twice: run `check.mjs` alone, which runs the steps of `check.json`. When `check.json` does not cover the whole gate, run only the part it misses. Suites that do not share data run at the same time (the same `group` in `check.json`).
- **Every standard names its enforcer.** A rule nobody enforces is a recommendation.
- **A new check replaces another one or catches an error that really happened.** One that finds nothing over several features is removed or sampled.
