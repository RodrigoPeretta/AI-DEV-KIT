# Spec and plan templates

## spec.md

~~~markdown
# Spec: F<ID> <Feature name>

_PRD: docs/PRD.md#f<id>. Decisions: <refs>. Depends on: <features>._

## 1. Overview
What this feature delivers and how it fits the architecture (components touched or created).

## 2. Scope
**Included:** ...
**Excluded:** ... (with where it lives instead, if anywhere)

## 3. Requirements
Testable statements. The contract's Coverage table references them.

**Business rules** (who can, when, how much, what is refused): the project's numbers, the same as in `docs/rules.md`; their tests carry the number.
- **R14** <a date that only becomes more precise is not a delay>

**Other requirements** (behavior, error cases, UI, constraints): numbered in this spec only.
- **S1** <behavior>
- **S2** <error case: when ..., the user sees ...>
- **S3** <UI requirement: the time zone select is searchable>

## 4. Design
- **Components:** modules, routes, jobs and their responsibilities (paths and exported names the tests will import).
- **Data:** entities and fields added or changed, constraints, migrations.
- **Interfaces:** request and response shapes, events, error codes.
- **Screens** (when the feature has any): for each, its page model (`.claude/skills/_shared/visual.md`, part 2) or the layout it uses instead, its field groups, its primary action, its destructive actions, and what it shows when loading, empty and on error.
- **Decisions applied:** <TD refs and what they imply here>.

## 5. Testing strategy
What is tested at which level (unit, integration, end to end), test data, fixtures, and which contract items are evaluator only.

## 6. Assumptions and local choices
Choices made in this spec that no TD covers, each with one line of why.
~~~

**Size.** A small feature has a short spec. Write what the developer and the tester need, nothing more. Exact code belongs in the code, not in the spec.

## plan.md

~~~markdown
# Plan: F<ID> <Feature name>

## Phase 1: <outcome, e.g. "data model and repository">
- Steps: <what to do, in order>
- Files: <created or changed>
- Reuses: <existing components and modules, and the reference file to copy for each new kind of file>
- Done when: <check, e.g. "migration applies; repository tests pass">

## Phase 2: ...
~~~

**Rules for phases**
- Each phase ends in one commit with a green build (commit gate and the tests of what it built).
- Order phases so the riskiest or most foundational part comes first.
- Steps say what and where, not how in code. "Add the lockout check to the login service, using the attempts counter" is a good step; a pasted function is not; "implement login" is too vague.
