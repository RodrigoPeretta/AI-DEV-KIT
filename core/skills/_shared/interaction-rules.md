# Interaction rules (shared reference)

Every skill that talks with the user (`start-project`, `prd-writer`, `architect`, `project-base`, `research`, `decide`, `spec-writer`, `deliver`, `close-feature`, `release`) follows these rules.

## Language

Read `## Language` in `AGENTS.md`. Talk with the user in the conversation language; write documents in the document language; commit messages are always English. Code identifiers, commands and paths stay as they are. If the section still says `<to be defined>`, ask once (or run `start-project`).

## Ask, recommend, do not invent

- When something the user did not say matters, **ask**. Do not fill gaps with plausible inventions. If the user does not know yet, record it as an open question with the wave it must be answered by.
- When you ask for a choice, **recommend** one option and say why in one line, with the alternatives and their trade-off.
- One topic per question. Up to four short questions together when they are independent.

## Show before asking for approval

- **Tool output is not on the user's screen**: the terminal folds it. Whatever the user must see (a script's table, a test result, a link) goes into your reply itself.
- Anything the user must approve (an understanding, a summary, a list of decisions, a proposal) goes in a **visible chat message first**, complete, and the approval is asked in the chat right after. Never ask for approval of something the user cannot see on the screen (a collapsed summary, a file they did not open, a dialog that hides the text).
- **Approving files: say where they are.** When the thing to approve was written to files (spec, plan, contract, PRD, decisions, a proposal), the message lists each file with its path as a clickable link, plus a summary of what is in it (the decisions or rules it introduces, anything the user should know before approving). The question itself repeats the main path, because the dialog can hide the message.
- **What an approval message has**, in this order and within one screen: (1) what will be built, in the user's words, 4 to 8 lines; (2) **the decisions that are theirs**, each with the options and your recommendation (no decision open: say so), and each **consequence** of a rule that they may not expect, with its worst real case, what they would see, and `keep` or `change` as your recommendation (a consequence listed without an opinion leaves the analysis to the user); (3) what it touches that deserves care (data, access, existing rules, new dependencies, cost) or "none"; (4) what was left out; (5) the links, the one to read first. For a feature that is `spec.md`; `contract.md` is the list of tests, linked last and never as the main file. Nobody should have to open a file to know what they are approving.
- Long understandings are shown **in parts** (one block per area, about 200–300 words) and confirmed part by part, then summarized once at the end.
- **A choice is asked with the question tool** (`AskUserQuestion`), never as a numbered list to answer by typing: yes or no, one of a few options, accept, reject or later. Text only for what needs the user's own words (an idea, a name, an example). Decision dialogs are fine for **choices** as long as each question carries its own context: one line of why it matters, the recommended option first with "(Recommended)", and the trade-off of each option in its description. The dialog can cover earlier text, so the question must stand on its own.

## Depth

**Triage every decision first.** Not every decision deserves a discussion. Before asking, classify each one and say the class in one line:
- **clear**: one option fits this project well and the choice is easy to reverse (or the PRD, a decided TD or an explicit user preference already points to it);
- **trade-off**: two or more viable options with different consequences for this project, or a choice that is hard to reverse. Name the trade-off in one line ("faster to build vs. scales past one server").

Then read `Depth` under `## Working mode` in `AGENTS.md`. It sets how much each class gets in `architect`, `research` and `spec-writer`:

| Depth | Clear decisions | Trade-off decisions |
|---|---|---|
| `simple` | In one proposal with every recommendation; approved in a block, with exceptions ("all fine except TD-04") | In the same proposal, highlighted, with the trade-off in one line |
| `normal` (default) | Quick confirmation of the recommendation | **Short discussion before asking**: the viable options with what each means for this project, what is being assumed, the cost of reversing, then the recommendation and the question |
| `advanced` | Quick confirmation of the recommendation | Research first (current versions, real-world limits, evidence), then the discussion, then the question |

A discussion is a conversation, not a dialog box: present it in the chat, let the user react, and ask the question only when the user is ready.

The user can change depth at any time, for one decision ("let's discuss TD-04") or for the rest ("the rest can be quick"). Whatever the depth, finish with a review of the whole set before recording it.

**Tooling and project foundation are always decided by a proposal document** (`project-base`), whatever the depth.

## Commands the user must run

When something must be run by the user (a step the permissions block on purpose, or one that needs the user's credentials), collect every such command of the stage into **one block at the end**, in run order, with the folder to run it in and one line on why it is the user's. Never scatter them across the session. Before handing a command over, try the safe version yourself when it is allowed (for example `git branch -d`, which refuses unmerged work); hand over only what was refused or needs credentials. A step that repeats in every feature and only needs a credential the user stored once belongs in CI, not in this block (`project-base`, Hosted services).

## Pause between stages

Conducting skills (`start-project`, `/feature`) pause after each stage: show what was produced, say what comes next and ask whether to continue now.

- **The user never types the next stage's command**: the conductor invokes the skill itself. Name stages by what they do, not by skill commands that look like instructions.
- **One thing at a time**: first "continue?", then, after yes, the stage's first question in plain words, with "answer right here".
- When recommending a new session, say exactly what to type in it.
