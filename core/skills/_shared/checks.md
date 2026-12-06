# Where checks live (shared reference)

Doing it right the first time is cheaper than checking it. Prefer, in this order: **a good example or a ready component** to copy; **a rule in the guideline** the writer reads; **a deterministic check**; **a review by a model**.

Each rule is checked in **one** place, the cheapest that works:

| Moment | What is checked here | Budget | Model? |
|---|---|---|---|
| On edit | Type errors in the edited file | seconds | no |
| On commit (`check:commit`) | Production code: types or build, architecture rules. All files: lint, format, commit message | about 15 s | no |
| End of the implementation and of each fix (`check:fast`) | The above on everything, tests included, plus dead code | about 1 min | no |
| Feature verification | Full gate (`check`), contract, review | minutes | yes |
| Merge | Full gate on the merge result | minutes | no |
| Release | Full gate from a clean environment | minutes | only with `deep` |

- **What a tool enforces, a model does not check again.** Reviewers judge what needs judgment.
- **A result is valid for its commit.** A gate that passed on this exact commit, with a clean tree, is not run again in the same cycle.
- **Every standard names its enforcer.** A rule nobody enforces is a recommendation.
- **A new check replaces another one or catches an error that really happened.** One that finds nothing over several features is removed or sampled.
