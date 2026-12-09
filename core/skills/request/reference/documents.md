# Documents for a project that already has code

Suggested by the `request` skill after the work is delivered; generated only if the user accepts. In the user's language. Each must be **short**, written **from the code** and useful to the next person. If a document would say nothing that the code or the README does not already say, do not suggest it.

## What is known and what is guessed

Code shows **what** was decided. It almost never shows **why**. Never invent a reason.
- What you saw: state it, with the file.
- What you concluded: mark it `(deduced, to confirm)`.
- What you do not know: "Reason: not recorded. Ask the team."

Someone confirming it removes the mark.

## Offered first

| Key | What | Offer when |
|---|---|---|
| `architecture` | `docs/architecture.md`, the page "How this project works" | The project has more than a handful of files |
| `pr-check` | `.github/workflows/check.yml` | Always: today nothing stops a pull request that breaks the checks |

## Offered when the work shows the need

One at a time, at the end of the delivery that showed it, with that reason, if `docs/kit.json` does not have it yet:

| Key | What | The need |
|---|---|---|
| `adr` | `docs/adrs/ADR-NNNN-<slug>.md` | This change made, or ran into, a choice that is expensive to undo and that someone new would question |
| `rules` | `docs/rules.md` | Two places of the code disagreed about a business rule, or the rule had to be dug out of the code |
| `tests` | the first tests | You changed code with risk and the project has no test tool |

`docs/changes/` is not suggested: every change already writes there.

## How

**How this project works** (`docs/architecture.md`): **at most 100 lines**, for someone who arrives today. Paths in backticks, relative to the root: the check warns when one no longer exists. Run `node .claude/skills/request/scripts/hotspots.mjs` first.
1. **Running it**: the commands, proved by running them.
2. **Map**: a Mermaid diagram of the parts and one main action followed from the screen to the storage.
3. **Patterns**: for each common task (a new screen, a rule, a table, a test), the steps and **one existing file to copy**: the best recent one, not the most common one. Only what is particular to this project.
4. **Care**: what breaks easily and why, the delicate files, problems you verified (worst first, at most 10). Old problems are listed, not charged: only new code has to be right.
5. **In conflict**: where the code does the same thing in two ways, with both files. Do not choose: ask the user which one counts, by click, at most 3 questions, and write the answer as the pattern. Unanswered, it stays here.

Never list every file or repeat what a name already says.

**Pull request check**: on a branch of its own, run `node .claude/check.mjs --github`, read the file it created, adjust what the project needs to run (a database service, environment variables that are not secrets) and commit. If another workflow already runs the same tests, say it and let the user choose. Tell the user, in plain words, what the command printed: it only blocks after an administrator requires it, and private repositories on GitHub's free plan cannot require it.

**Rules**: number them `R1`, `R2`...; one verifiable sentence each, with file, and the test that covers it or "no test". Start with the area that was just changed; say in the first line which areas are covered. Two places that disagree are a finding, not a rule: list them at the end.

**ADR**: status `Deduced from the code` (or `Accepted`, if it was decided now), date, context, the decision, what else could have been chosen, consequences seen in the code, reason (see above).

**Tests**: propose the stack's usual tool and cover what the last change touched plus the riskiest rule. They lock **today's behavior**, even when it looks wrong; what looks wrong goes to "Care".
