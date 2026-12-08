---
name: request
description: "Entry point for ANY request to build, change, fix, improve, continue or investigate software, in the user's own words ('I want a system for...', 'fix this', 'it also needs to...', 'quero construir...', 'corrige isso', 'continua'). Works out the situation from the words, the files and git instead of asking, says it in one line, does the work at the right size, and only then suggests what the project is missing (documents, tests, decisions). Use it first, before touching code. Do NOT use for questions and conversation that change nothing, or when another kit skill is already leading the work."
---

# Request

The user says what they want. **You work out the rest.** Never ask what kind of work it is, how big it is, whether the project is new, who works on it or which path to take.

**First solve, then suggest.** Someone who came with a bug wants the bug fixed. Trust comes from that; suggestions come after it.

## 1. Understand

The session starts with the project's situation already computed. If it is not in the conversation, run `node .claude/skills/request/scripts/situation.mjs`.

| What | Where it comes from |
|---|---|
| Kind of work | The user's words, read against the project |
| State of the project | The computed situation |
| Size and risk | **The code that will change**, not the words: find it and read it before deciding |
| Who works on it | The computed situation |

| They want | And the project is | Do |
|---|---|---|
| Something new built | empty | Invoke the `start-project` skill with the request |
| Something new built | existing | Part of it: "Change" below. Clearly another product: say so and ask where it goes |
| A fix | any | "Fix" below |
| A change or addition | on the short path | Invoke the `build` skill (its "Changes") |
| A change or addition | on the full path | `/feature` for a feature, `/decide` for a decision that changed |
| A change or addition | without a process | "Change" below |
| To continue | any | The unmerged branch, its last commits, uncommitted files and the computed "next" tell where it stopped. Go on from there |

**Risk** is high when the code that changes decides money, permissions, personal data, deletion or migration of data, or actions at the same time. "Fix the text on the payment screen" is low; "fix the payment total" is high.

In doubt between two sizes, take the lighter one, and go up when the code shows risk. Going up is announced in one line.

Find the code with one or two quick searches. Then, **before running checks or editing anything, write one line to the user** with what you understood, and go on without waiting. It is their chance to correct you:

> Fix in the late fee calculation; existing project, 3 people; it involves money, so I will test the limits too.

Ask only what is **about the business, changes the result and cannot be found in the project** ("is the fee per day or per item?"), by click (`AskUserQuestion`). Everything else is decided and reported at the end.

## 2. Do

In every case:
- **Do not touch what was not asked.** No reformatting, renaming, upgrading or cleaning. Other problems you see become suggestions.
- **Write like the code around it**: its language, names, layers, test tool and commit style.
- **Run `node .claude/check.mjs` before the first edit**, except for a trivial one. The first time in a project it finds the checks and records the problems that were already there: commit `.claude/check.json` and `.claude/check-known.json` with the kit. A check that could not run (dependencies not installed): install them and run it again.
- **Run it again at the end** and show its result. It has to say that the work can be delivered; a known problem that you fixed leaves the list by itself, so commit the list. Never make it pass by weakening or skipping a check. The warnings are for the user to know, not for you to fix.
- The user's uncommitted files are theirs: never commit, stash or discard them. If they are in files you must edit, edit and leave the commit to the user.
- With commits in the repository, work on a branch named after the work. **If the kit is not committed yet, commit it first, alone** (`.claude` and what the installer created), so that the change can be reviewed without it. Without any commit in the repository, do not commit at all; say it at the end.
- Commits: the project's style, plus `Agent-Role: developer` and `Assisted-by: <agent>:<model>` (`../_shared/commit-format.md`).

### Fix

1. **Reproduce it.** A test that fails because of the problem, in the project's test tool. No test tool: reproduce by running, and do not add one now. Cannot reproduce: say what you tried and ask for the one thing that is missing.
2. **Find the cause**, not the place where it shows. Look for the same cause elsewhere; fix it there only when it is the same behavior, otherwise report it.
3. High risk: before changing, add tests for what that code does today and must keep doing.
4. Fix with the smallest change. The test goes green and the check passes.
5. Run the app and see it, when it can run.

### Change

1. Say which existing behavior it affects. Several screens or rules at once, or more than a day of a person's work: invoke the `build` skill with a plan of **this change only**, never of the whole system.
2. Before changing existing code that has risk and no test, add tests for what it does today.
3. One behavior at a time: test, code, green, next.
4. Run the app and walk the new path and one old path.

### Record

Except for a trivial edit (a text, a color), write `docs/changes/<yyyy-mm-dd>-<name>.md` in the user's language, about 10 lines: **what** changed, **why** (the request), **rules** affected, **how it was verified**, **risk** and what to look at in review. One file per change, so that people do not collide. If the project has `docs/plan.md` rules or ADRs that the change touches, update them in the same commit.

## 3. Deliver

Show, short: what was wrong or asked, what changed, how it was proved, what you decided alone, and what did not pass. With a team, or a remote, the change record is the pull request's text: offer to open it; never push without a yes.

## 4. Suggest

Only now, and only once per project. Skip it if the situation lists no missing document, or if the work is not finished.

**Suggest from what you saw**, with the reason and the number: "nothing explains how the 42 files connect", "3 important choices without a record". At most 4 items, the most useful first, none you cannot justify with this project's code. What each document is and when it is worth it: `reference/documents.md` (`pr-check` is the automatic check on pull requests). The change you were asked for is already delivered in a message **before** this question.

Ask with `AskUserQuestion`, multiple choice: "The project already has code, but some documentation is missing. What should I generate?" in the user's language. Without that tool, list them and wait.

**Before asking**, write `docs/kit.json`, `{"offered": {"<document>": "asked"}}`, with **every** missing document the situation listed, and commit it: someone who does not answer is not asked again either. After the answer, change each to `accepted` or `declined` and generate what was accepted, in a commit of its own. What was not accepted comes back only if the user asks.
