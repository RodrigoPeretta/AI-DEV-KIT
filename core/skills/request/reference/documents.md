# Documents for a project that already has code

Suggested by the `request` skill after the work is delivered; generated only if the user accepts. In the user's language. Each must be **short**, written **from the code** and useful to the next person. If a document would say nothing that the code or the README does not already say, do not suggest it.

## What is known and what is guessed

Code shows **what** was decided. It almost never shows **why**. Never invent a reason.
- What you saw: state it, with the file.
- What you concluded: mark it `(deduced, to confirm)`.
- What you do not know: "Reason: not recorded. Ask the team."

Someone confirming it removes the mark.

## Which ones

| Key | Document | Suggest when | Stays true because |
|---|---|---|---|
| `architecture` | `docs/architecture.md` | About 20 code files or more, or it took you effort to find your way | Each change that moves a part updates it in the same commit |
| `rules` | `docs/rules.md` | Business rules are spread over the code | The rule's number goes in the name of its test |
| `adr` | `docs/adrs/ADR-NNNN-<slug>.md` | At least one choice that someone new would question and that is expensive to undo | It is never rewritten, only replaced by another |
| `tests` | the first tests | No test at all | They run |
| `debt` | `docs/tech-debt.md` | You saw real problems outside the request | A line leaves when the problem is fixed |

`docs/changes/` is not suggested: every change already writes there.

## How

**Architecture**, one or two pages: a Mermaid diagram of the parts; one main action followed from the screen to the storage; how to add a feature (files in order, each with one to copy); what breaks easily.

**Rules**: number them `R1`, `R2`...; one verifiable sentence each, with file, and the test that covers it or "no test". Start with the area that was just changed; say in the first line which areas are covered. Two places that disagree are a finding, not a rule: list them at the end.

**ADR**, at most 3 at first: status `Deduced from the code`, date, context, the decision, what else could have been chosen, consequences seen in the code, reason (see above).

**Tests**: propose the stack's usual tool and cover what the last change touched plus the riskiest rule. They lock **today's behavior**, even when it looks wrong; what looks wrong goes to `debt`.

**Debt**: one line each: problem, file, what can go wrong, how hard. Worst first, at most 10, only what you verified. Old problems are listed, not charged: only new code has to be right.
