# Business rules (shared reference)

Used by `request`, `build`, `spec-writer` and `write-tests`. The check (`node .claude/check.mjs`) reads the rules and their tests by number.

## Where

`docs/rules.md`, or the Rules of `docs/plan.md` on the short path when the project has one. Only the rules that the work touches; never a survey of the system. A **business rule** is who can, when, how much, what is refused; not texts, looks or technical details.

```markdown
# Rules

## <area>
- **R7.** Who has a late loan cannot renew, not even the items on time. (`src/domain/loans.ts`; since 2026-12-08, before: renewing freed the person)
```

- One verifiable sentence in the user's language; what comes between parentheses is where it lives and its history (on the full path also the feature and the PRD's reference: `F05, PRD A1`). Next free number; a number is never used again. No heading of area until there are several.
- A PRD or a request may number rules its own way (R13, A1, I2). Keep its number when `R<n>` is free and means the same rule; otherwise take the next free number and cite the original between the parentheses.

## Tests

- **The number goes in the name of each test of the rule**: `it('R7: ...')`, `R7_Refuses...()` in C#, `test_R7_...` in Python. Existing tests of it are renamed, not duplicated.
- A rule's test has **the refused case, the accepted one and the exact limit**, and checks the reason of the refusal, not only that something failed.
- Other tests (screens, wiring, technical requirements) carry no `R<n>`.

## What the check does

It blocks a rule that lost its tests, a duplicated number and a new or changed rule without a test, shows every changed rule, and puts the tests of the touched rules to the proof: in a copy, it undoes the change and breaks the new code on purpose.
- `✗` on a line: the test does not notice that line's lock being taken away; write the missing case.
- `!` on a line: look at it; a limit of the rule needs its case, the rest can stay.
- A line that is certainly not a rule may get the comment `check:not-a-rule`, and you tell the user.

## Contradictions

A request, a spec or a test that goes against a rule is a question before any edit, by click: change the rule for everyone, make an exception (which one), or leave it as it is. Show the rule and since when. Unless the request itself says that the rule changes: then change it and say so. Never erase or bend a test of a rule to make a change fit.

## High risk

Money, permissions, personal data: dispatch the `checker` agent once with the rules touched, their tests and the diff's base, asking for the case that the rule implies and no test covers. Write a test for each one that it proves.
