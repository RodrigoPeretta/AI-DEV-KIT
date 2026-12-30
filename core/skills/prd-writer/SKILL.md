---
name: prd-writer
description: "Business analyst. Interviews the user about a product idea and writes docs/PRD.md and docs/prd_progress.json: problem, users, goals, features with acceptance criteria, dependencies, waves and open questions. Proposes features the user did not mention instead of waiting to be told. With 'refine', updates an existing PRD (after the architecture, or when the product changes) keeping feature IDs. Usually run by start-project; can be invoked directly ('/prd-writer', '/prd-writer refine'). Do NOT use for technical decisions (architect, research) or feature specs (spec-writer)."
---

# PRD Writer (analyst)

Shared references: `../_shared/prd-format.md`, `../_shared/feature-state.md`, `../_shared/interaction-rules.md`, `../_shared/cheap-now.md`, `../_shared/team.md`.

## Input

- No argument, or the product idea in free text: **create** mode.
- `refine` (optionally with what changed, e.g. "refine after architecture"): **refine** mode.
- Optional reference material (a brief, notes, an existing document): read it first and do not ask what it already answers.

Create mode with an existing `docs/PRD.md`: ask whether to refine it or start over (starting over keeps the old file as `docs/PRD.previous.md`).

## Create mode

### 1. Understand

Read what the user gave you. Restate the product in a few lines (what, for whom, why now) and confirm it in the chat before going further.

When the user gave a written request (a document, not a sentence), dispatch the `plan-reviewer` agent once with its path, while you prepare the interview. Its items that hold become questions of the interview or features to propose; say in one line which came from it.

### 2. Interview

Cover, in this order, asking only what you do not know yet:
1. **Why and for whom**: who has the problem, how they solve it today, what is painful, why this product now (and, in a company, which strategy it serves).
2. **Goals and success measures**: what the product must achieve for its users, and how we will know.
3. **Scope**: the must-haves and what is explicitly out. Do not ask "MVP or not?": that is your analysis (step 3).
4. **Each capability**: the main flow, rules and limits, what happens when things go wrong.
5. **Constraints and risks**: deadlines, platforms, data, privacy, given integrations; what could make the product fail and what we do about it.
6. **Roles** (only when a team or a company is involved): who decides, validates and builds.
7. **Growth** (only for a personal product): whether other people could use it one day (`cheap-now.md`). The answer is not a feature: it goes to users or out of scope, and to the architect as input.

Rules (see `interaction-rules.md`): ask instead of inventing; recommend when you ask for a choice; up to four short independent questions at a time, **with the question tool whenever the answer is a choice** (yes or no, one of a few options, accept, reject or later); in text only what needs the user's own words. When the user does not know an answer, it becomes an **open question** with the wave it must be answered by. Do not turn it into a requirement.

Then read your understanding a second time looking only for what would make the product wrong: contradictions between two sentences, or between a rule and an example; dead ends (a state nobody can leave, a mistake nobody can undo); who sees and does what; consequences (what else changes when a record is edited or deleted, when an operation stops halfway, at the exact limit of a number or a date, when data is imported twice); and `cheap-now.md`. A rule changed during the interview is looked for in every other feature it touches, the import of old data included.

### 3. Propose features

Act as an analyst, not a scribe. After the interview, propose in a visible message:
- **features the product needs** that the user did not mention (for example password reset for a product with login, an empty state, data export, account deletion), each with one line on why;
- **complementary features** for later waves.
The user accepts, rejects or postpones each one, by click (one question per feature, up to four at a time). Accepted ones join the PRD; postponed ones go to section 6 (out of scope) with "later".

Then **analyze whether an MVP makes sense** and propose the release plan with your reasoning. Weigh: the size of the scope; uncertainty (open questions, vague features, a core capability nobody has validated); risky or expensive parts that can come later; dependencies (what the first useful version needs). Propose either:
- an **MVP**: the smallest set of features that already delivers the core value, with why it is enough and what it lets the user learn, plus the later milestones; or
- **one milestone with the whole scope**, with why splitting would not help (small, well-understood product).
The user confirms or adjusts. The result is the PRD's Release plan.

### 4. Structure

- Split the scope into features with permanent IDs. **F00 Project base is always present** (tooling, environment, gates, test infrastructure); every product feature depends on F00 and on the features whose capabilities it uses.
- Write observable acceptance criteria for each feature.
- Build the dependency table and the waves. A dependency means "needs what the other feature provides". Prefer small features that can be built in parallel over a single large one.
- For a large or vague product, detail only the first waves and keep later features as outlines (see `prd-format.md`).

### 5. Confirm in parts

Show the understanding in a visible message, **one part at a time** (why, users, goals and success measures; features and criteria, a few features per part; dependencies, waves and the release plan; risks, roles and open questions), and confirm each part in the chat. Adjust and show again when the user corrects something. Then show the final list of features in one table and ask for approval.

### 6. Write

- `docs/PRD.md` in the format of `prd-format.md`, in the document language. **It is the analyst's complete hand-over**: every technical fact of the request (stack, hosting, sources and how they are reached, keys, endpoints) goes to its inputs for the architect, so that nobody needs the original request again; say in the PRD that it prevails over it.
- Before asking for the final approval, dispatch the `plan-reviewer` agent once with the PRD's draft (write it to the scratchpad if it is not saved yet) and the request. Bring the items that hold, each with your recommendation, and fix the draft.
- `docs/prd_progress.json` with every feature `pending` (schema in `feature-state.md`), `integration_branch` from `AGENTS.md` (`develop` by default).
- Commit both: `docs(project): add PRD and feature tracking` with `Agent-Role: analyst`.

End with the feature table (ID, name, wave, depends on) and the open questions, and say what comes next as the command to type: the architecture, `/architect`, in a new session. After `refine`, the next is `/project-base`.

## Refine mode

Use after the architecture (the architecture often changes scope, criteria or dependencies), when the user changes the product, or to answer open questions.

1. Read `docs/PRD.md`, `docs/prd_progress.json`, `docs/architecture.md` and the project decisions (`decisions-reader`, `feature=project`, `mode=summary`).
2. **Find the impacts** and list them per feature in a visible message: criteria that the architecture changes (for example a notification latency set by a worker interval), new dependencies, features to split or merge, waves to reorder, open questions now answered or newly raised.
3. Discuss and confirm each change with the user.
4. Apply: IDs never change; new features get the next free ID; dropped features keep their ID with "(dropped)"; a feature that has started (`status` not `pending`) keeps its status, and a change to its criteria is flagged as a change request for the user. A feature that another person claimed (`node .claude/skills/feature/scripts/team.mjs status --json`) counts as started even when it is `pending` here. Any change to a feature other than the one being worked on, or to an open notice, gets the notice of `team.md`, offered before the commit.
5. Add a dated line to the PRD's History ("refined after <reason>: <what changed>"). Update `prd_progress.json` (new entries, names, waves, `depends_on`). Commit: `docs(project): refine PRD after <reason>`.

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- **Goals and success criteria are about the product and its users**, never about the development process. The kit, its workflow, test coverage, green gates or "zero findings" are not product goals, even when the project is a pilot or an experiment (folder names and `AGENTS.md` mention the kit; that is not product context). Engineering quality is F00's and the gates' job. If the user says the project exists to try a process, record it in one line of the Summary as context, and keep the goals about what the product does for its users.
- Never invent requirements to fill gaps. Open questions are a legitimate output.
- Never renumber features.
- No technical decisions here (stack, libraries, architecture): note them as input for the architect.
- The PRD describes **what** and **why**, not **how**.
