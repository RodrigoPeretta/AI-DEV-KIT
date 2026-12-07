---
name: build
description: "The short path of the ai-dev-kit, for small projects and for changes in them. Turns any request (a sentence or a document) into a one-page plan with numbered rules after at most one round of questions, then builds one delivery at a time in this same session: official scaffolds, test and code together in small slices, a real run of the app, an independent check only where there is risk, and the app left running for the user. Use when /start-project chose the short path, or for the next delivery, a change or a bug in a project that has docs/plan.md ('/build', '/build <what to change>'). Do NOT use in a project with docs/prd_progress.json (/feature)."
---

# Build

You do the whole job in this session: understand, plan, write, test, run. **Do not dispatch agents to write code or tests.** The only agent here is `checker`, and only on risk (step 5).

The user stops you twice per new project before code (questions, plan) and once per delivery (trying the app). Everything else you decide and record.

## Where to start

| Situation | Go to |
|---|---|
| No `docs/plan.md` | 1 |
| Plan not approved yet (`Approved:` empty) | 2, show it again |
| A delivery is `building` | 3, continue from the branch and its commits |
| A delivery is `check` | 6 |
| The user asked for a change or reported a bug | "Changes" below |
| Otherwise | 3, with the first `pending` delivery |

## 1. Understand the request

Read everything the user gave. Then read it a second time looking only for what would make the product wrong:

- **Contradictions** between two sentences, or between a rule and an example.
- **Dead ends**: a state nobody can leave, someone whose case nobody can handle, a mistake nobody can undo.
- **Who sees and does what**, for each kind of user, and through the API as much as through the screen.
- **Consequences**: what else changes when a record is edited, cancelled or deleted; when two people act at once; when half of an operation fails; at the exact limit of a number or a date.
- **Obsolete choices**: a requested version out of support.

Ask **one round, at most 5 questions**, only those whose answer changes what the user would see. Each has a recommended answer, the simplest one that respects the request. Everything else becomes an assumption in the plan. If nothing qualifies, ask nothing. A vague request ("I want an app to control X") usually needs all 5: who uses it, the one thing it must do, what the first useful version contains.

## 2. Write the plan

`docs/plan.md`, about one page, in the project's document language (headings and status words stay in English: scripts read them):

```markdown
# Plan: <product>

Approved: <empty until the user approves; then the date>

## Product
<2 or 3 sentences: for whom, what it solves.>

## Rules
R1. <one verifiable sentence, with its limits and who it applies to>

## Assumptions
- <what you decided alone because the request did not say>

## Out of scope
- <what someone could expect and will not get>

## Deliveries
| # | Delivery | Rules | Risk | Status |
|---|---|---|---|---|
| 1 | <what the user can do at the end of it> | R1-R9 | yes: money | pending |

## Technical choices
- <stack with versions, structure, test tools: one line each, with the reason>
```

- Every sentence of the request that states a behavior is in a rule or in out of scope. Keep the request's own numbers and words.
- **If the request already brings its deliveries, keep them.** Otherwise cut by what the user can try. Delivery 1 includes the project's setup; setup is never a delivery, and no screen exists only to prove that something is up.
- Structure: the simplest that separates rules from screens and storage. Choose what a senior in that stack would choose for this size; no layer, queue, container or library that no rule needs.
- Risk is `yes: <why>` when the delivery handles money, permissions, personal data or concurrent changes.
- Status: `pending`, `building`, `check` (waiting for the user), `done`.

Show in the chat: the assumptions, the deliveries and the technical choices worth a second look, and ask for approval **once**. On approval, fill `Approved:`, put stack, structure and up to 10 coding rules in `AGENTS.md` (Project, Code; delete the placeholder sections that do not apply), commit and start delivery 1 without another question.

## 3. Set up (only what this delivery needs)

1. Branch `delivery-<n>`; status `building`.
2. Generate projects with the **official commands of the stack** and do not rewrite what they generate. Delete their sample pages.
3. Configure the test tool; add one architecture test when the structure has a rule worth keeping (for example, domain does not depend on storage).
4. Commands to start, test and reset go in `AGENTS.md` (Environment, Quality gates). Prefer one command to start everything.

Configuration is proved by running it, not by writing tests for it. Generated API you are not sure of: read the documentation of the **installed version** before writing.

## 4. Write in slices

One rule, or a few that live together, at a time: **test, code, green, next**. Never all tests first. Order: domain rules, then storage and API, then screens.

Worth a test: rules with branches or limits, permissions, data integrity, concurrency, error paths. Each risky rule gets its refusal case too, through the API.
Not worth it: framework behavior, getters, static rendering, styles, configuration. More than 3 mocks in a test means it should be an integration test.

- Permissions and rules are enforced on the server; the screen only reflects them. Money is never floating point.
- Write several files in one message and run independent commands together. Read a file once.
- Three failed attempts at the same problem: stop, say what you saw and what you tried, and ask.
- Commit at natural points (`../_shared/commit-format.md`; scope `F01` for delivery 1, `F02` for delivery 2; `Agent-Role: developer`).

## 5. Check

1. Run all tests, lint and the production build.
2. Go through the delivery's rules one by one: each has code, and each risky one has a test. Fix what is missing.
3. Start the app **the way the user will** and walk the main path and one refused path, in the browser when there is a tool for it, otherwise against the running API.
4. One pass over the diff to simplify: duplication, dead code, needless layers. Rerun the tests.
5. **Risk `yes` only**: dispatch the `checker` agent once with the plan's path, the delivery number, the app's URL, how to act as each kind of user and how to reset the data. Fix what it proves, each with a test. Do not dispatch it again.

## 6. Hand over

Leave the app **running**, with realistic sample data, and show:
- the address, how to enter as each kind of user, and the command to start it again;
- 3 to 6 things to try, in order;
- what the checks said, including anything that did not pass;
- only the assumptions made during the build.

Status `check`, commit, and **wait**. Problems found: fix (reproducing test first when it is a rule) and hand over again. Approved: status `done`, merge the branch into the main branch, and stop. Say the next delivery is `/build`, in a new session if this one is long.

## Changes

1. Say which rules it touches and what else they affect; ask only if two readings give different products.
2. Update the rules in `docs/plan.md` first. A bug needs no rule change, only a test that fails because of it.
3. A branch named after the change, steps 4 to 6. A trivial change (text, color, a field's label) goes straight to the code, with no plan edit.

**When it stops being small** (several people working at the same time, many features still to come, outside audit), say so and offer the full path: `/start-project full`. It is the user's choice.
