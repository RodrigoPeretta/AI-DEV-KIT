---
name: spec-writer
description: "Writes a PRD feature's spec.md, plan.md and contract.md from the PRD, the architecture and the decisions in force, after a short interview about what is still open. Guarantees that every PRD acceptance criterion and every spec requirement is covered by a contract item (or has an explicit reason not to be). Records new strategic decisions in docs/decisions/. Refuses outline features and features with open questions due by their wave. Use after research for a feature ('/spec-writer F03'), usually through /feature. Do NOT use to implement (implement-and-evaluate) or to change decided TDs (decide)."
---

# Spec Writer

Shared references: `../_shared/contract-format.md`, `../_shared/decision-format.md`, `../_shared/prd-format.md`, `../_shared/interaction-rules.md`, `../_shared/rules-format.md`, `../_shared/team.md`, `../_shared/visual.md` (features with screens). Templates: `reference/spec-and-plan.md`.

## Input

`F<ID>` (or feature name; if absent, the next feature ready to start per `prd_progress.json`). Optional: `regenerate` (rewrite an existing spec after a decision changed); `lane=light` (`../_shared/lane.md`); `promote` (complete the documents of a light feature that moved to the full lane); `amend` (the scope changed during the build, usually because a sync brought work another person merged: add or remove only the requirements and contract items involved, with new IDs that never reuse old ones, keep everything else, run the coverage gate on the whole, apply the PRD change with `prd-writer refine` when a criterion moves between features, offer the notice of `../_shared/team.md`, and show in the approval message only what changed).

## Procedure

### 1. Check readiness

Stop and explain when:
- the feature is marked `outline` in the PRD, or has open questions due by its wave: point to `prd-writer refine`;
- a dependency is not `done` and the user did not choose to work against a stub of it;
- the folder already has a spec and `regenerate` was not given: ask.

**A dependency found while writing.** When the spec needs something another feature creates (a module, a library, a shared piece), or the user decides this feature waits for another one, add that feature to `depends_on` in `prd_progress.json` and to the "Depends on" column of the PRD table, in the same commit as the spec, and say it in the approval message ("F<ID> waits for F<other>: the build starts after it is `done`"). The spec text alone is not enough: `status`, `feature` and the build read only `depends_on`. If the user chooses to build against a stub of it instead, record the ID in `stubs` of the feature in `prd_progress.json` and, in the spec, the stub and what replaces it later.

### 2. Load

- The feature in the PRD (story, capabilities, experience, errors, provides, acceptance criteria) and the cross-feature criteria it owns.
- `AGENTS.md`, and in `docs/tech-debt.md` only the open items scheduled for this feature. Not the whole `docs/architecture.md`: the decisions below already bring what applies; open a section of it only when a decision points there.
- The features of the same wave that are not `done`, from `prd_progress.json`, and who is building each (`node .claude/skills/feature/scripts/team.mjs status --json`): their PRD entry only (capabilities, provides, criteria).
- `docs/rules.md`: the business rules already in force. A behavior of this feature that goes against one is a question before writing (`rules-format.md`, Contradictions).
- Decisions in force for the feature, its dependency closure and `project` (`decisions-reader`, `mode=detail`). They are constraints.
- The project guideline (`stack/skills/project-guideline/SKILL.md`): where things go, the reference file to copy for each kind, the base components.
- `docs/conventions.md` (test helpers, factories, fixtures, data and configuration conventions that earlier features created: reuse them, never invent a parallel one).
- In the code, only the files this feature will touch or extend and the reference file of each kind from the guideline (find them by search, do not read folders whole). Earlier specs and contracts only when a decision or a convention points to one.

Read only this list. Each extra document is paid again on every turn of the session, and the list stays the same size as the project grows.
- For **F00**: `docs/project-base-proposal.md` and `technical-decisions-project-base.md` are the scope.

### 3. Interview (only what is open)

**Light lane:** one round at most, with the question tool, only what changes what the user sees; the rest becomes assumptions. If the interview or the code shows a trigger of `lane.md`, stop and report it to the conductor: the feature goes to the full lane.


Ask about what the PRD and the decisions do not settle and that changes the spec: edge cases, limits, UI states, error messages, data rules. Follow the depth setting. Classify each answer:
- a **strategic** technical choice (affects other features, hard to reverse, picks a library or pattern): record it as a TD in `docs/decisions/technical-decisions-<slug>.md` (`features: [F<ID>]`), as `research` does, with ADR candidate;
- a **local** choice: write it in the spec's assumptions.

### 3b. Features built in parallel

Before confirming the understanding, compare this feature with the features of the same wave that are not `done`. Look for a criterion of one that needs what the other provides: a menu filtered by permissions that another feature defines, a header that shows the user that another feature logs in, preferences saved in an account that does not exist yet.

While both are open, neither can wire that part: one would build against something that does not exist, or both would build it. Do not make one depend on the other, and do not build the other's part here. Propose a **linking feature** instead:
- ID `F<ID>b` (the next free letter), depending on both, in the next wave; the features of that wave do not wait for it unless they need it;
- it takes the criteria that need both, removed from the two features;
- each side leaves a seam for it (an extension point, a function ready to receive the data, provisional identifiers recorded in `docs/tech-debt.md`), named in the spec.

Show it in a visible message with the criteria that move, and recommend it. On yes, apply it with `prd-writer refine` before writing the documents. Offer the notice of `team.md` for the other feature, claimed or not: its spec may already include the part that moved. No overlap: say so in one line.

**Files in common.** Run `node .claude/skills/spec-writer/scripts/shared-files.mjs <integration> F<ID>` (after the plan is written, again with `--plan=<plan.md>`): it lists the files other open feature branches are changing and the shared lists most features changed. Where this plan touches one, the plan says so in the phase ("shared: `router.tsx`, also changed by F04"), adds only this feature's lines, registers from the feature's own module when the guideline has that pattern, and never reorders or reformats the file. A file that another open branch is rewriting goes in the understanding as a risk, with who owns that branch.

### 4. Review and confirm the understanding

**Full lane: someone else looks first.** Write the understanding (scope, main behaviors, error cases, assumptions) to the scratchpad and dispatch the `plan-reviewer` agent once, with `model: opus`, its path, the feature's ID and the files of the code it will reuse. Who wrote it defends it; the reviewer looks for what breaks. Check each item against the code or the document it cites before using it, then:
- `fix` that holds: correct the understanding;
- `user` that holds: bring it to the user with the example, what they would see and your recommendation. At most four, the worst first; the others become assumptions, listed with your choice;
- does not hold: drop it, with the reason in one line.

Show the understanding in a visible message, in parts: scope (included and excluded), the main behaviors and error cases, the assumptions, and what the review changed (one line each). Confirm in the chat.

**A rule that changes after the review is reviewed too.** When the user's answer, or writing the spec, creates or changes a rule, dispatch `plan-reviewer` once more (`model: opus`) with `scope=changes` and only those rules, after the documents are written and before asking for approval. The user's own rule gets the same look: say what it breaks and recommend. At most these two runs per feature.

### 5. Write the documents

In `docs/F<ID>-<slug>/`, in the document language, using `reference/spec-and-plan.md` and `../_shared/contract-format.md`:
- `spec.md`: what will be built and how it fits the architecture, with its **business rules** (`R<n>`, the project's numbers) and its other requirements (`S1`, `S2`...), so they can be referenced from the contract.
- `docs/rules.md`: add this feature's business rules, or update the ones it changes, in the format of `rules-format.md` (with `F<ID>` and the PRD's reference). The tester names their tests by those numbers, and the check blocks the delivery while one has no test.
- `plan.md`: phases small enough for one commit each, each with its steps, files, what it reuses (components, reference files) and done criterion. Phases are ordered so each one leaves the build green. A phase that touches a file in common names it ("shared: ...", step 3b, checked with `--plan`).
- `contract.md`: observable items per surface, the Prerequisites and the Gates.

**Light lane:** `Lane: light (<reason>)` under the spec's title; plan of at most 3 phases; contract items only for the PRD acceptance criteria, the business rules and the main error of each flow, with the `kit check` gate as always. **Promote:** keep what exists and add what the full lane needs (the remaining requirements, phases and items), then run the coverage gate on the whole.

### 6. Coverage gate

Build the contract's Coverage table from **both** sources:
- every PRD acceptance criterion of the feature (verbatim);
- every numbered spec requirement (behavior, error case, UI requirement, constraint).

Each row needs at least one item or an explicit reason ("visual polish: human check", "covered by F04's contract"). A row with neither is a gap: add items, or fix the spec, before saving. Do not save a contract with gaps.

Then run `node .claude/skills/spec-writer/scripts/contract-check.mjs <contract.md>`: it finds repeated IDs, items and requirements that do not match, and a contract above the size limit. Fix what it reports before showing anything to the user; a `Size:` reason goes in the approval message, because it is the user who accepts the cost.

Also check: every handle in an item is declared in Prerequisites and every declaration is used; no item needs a feature that depends on this one.

### 7. Save and hand over

- Write the three files.
- Update the feature in `prd_progress.json` only if needed (`updated_at`).
- On the feature's branch, commit `docs(F<ID>): add spec, plan and contract` (`Agent-Role: architect`), then `node .claude/skills/feature/scripts/team.mjs push` (`../_shared/team.md`, "At each stage"). On the integration branch, leave the files uncommitted: the orchestrator commits them when it creates the feature branch.

Report with the approval message of `interaction-rules.md`, `spec.md` as the main file; number of requirements and items, decisions recorded and assumptions come after it, in one or two lines. Next step: `implement-and-evaluate F<ID>` (or continue `/feature`).

## Rules

- **Questions by click.** A choice or an approval is asked with `AskUserQuestion` (approval: "Approve" first, "Adjust" for changes the user writes), never as a question at the end of the text. Text only for what needs the user's own words (a name, an idea, an example).
- The PRD says what; decisions say with what; the spec says how, inside those limits.
- Never contradict a decided TD. A conflict stops the interview: the path is `/decide`.
- The contract is behavior at the feature's boundary, never a list of classes or files.
- The plan is a guide for the developer, not code: name files and responsibilities, do not write implementations.
