# The ai-dev-kit framework

This document describes the method the kit implements: how a product goes from an idea to released versions with AI agents doing most of the work and humans deciding at the points that matter. The kit (skills, role agents, hooks and templates) is the executable form of this method.

## Two paths

The process is sized to the project. The **short path** (default) is one skill, `/build`: questions, a one-page plan with numbered rules, and one delivery at a time written by a single session, with test and code in small slices, a real run of the app and an independent checker only where there is risk. The **full path**, described in the rest of this document, is for projects with a concrete reason to pay for it.

## Why

Coding agents are fast and capable, but left alone they drift. They invent requirements to fill gaps, contradict decisions made a week ago, grade their own work generously and quietly route around rules they find inconvenient. The framework answers each of these failure modes with structure:

| Failure mode | Answer |
|---|---|
| Gaps filled by invention | Interviews that ask, and open questions that stay open until someone answers them |
| Forgotten or contradicted decisions | A decision collection that every later step reads as constraints |
| Generous self-grading | Execution and evaluation in separate roles, against a contract written before the code |
| Rules ignored when inconvenient | Deterministic enforcement (hooks and gates) instead of instructions alone |
| Unbounded autonomy | Human gates at the points that are hard to reverse |

## Principles

**Four pillars**

1. **Multiple agents, each in its own context.** Work is split into roles that run as separate agents with fresh context and the minimum tools they need. Parallelism is used where the work is independent, never for steps that depend on each other.
2. **Memory through decisions.** Technical decisions are written down as they are made, with their reasons, and become constraints for every later step. Significant ones become ADRs.
3. **Living documentation.** PRD, architecture, specs and contracts are updated as the product changes; an "as built" section records what changed between plan and code.
4. **Decision-anchored interaction.** Agents ask instead of assuming, recommend instead of only listing options, and show what they understood before asking for approval.

**Operating rules**

- **Deterministic first.** If a script, hook or gate can check it, do not leave it to a prompt. Prompts guide; enforcement prevents.
- **Adopt from observed errors.** New rules, gotchas and checks are added after a real failure, not in anticipation.
- **Separate doing from judging.** The role that writes the code never decides whether it is done.
- **Least privilege per role.** Each role agent can write only what its job requires, enforced by a hook.
- **Right the first time.** Examples, ready components and a short guideline come before checks, and each rule is checked in one place, the cheapest that works (`core/skills/_shared/checks.md`).
- **Ceremony proportional to the change.** A ten-line fix does not go through the same cycle as a new feature.
- **Done means verifiable.** "Finished" is a state anyone can check: gates pass, the environment runs, evidence is shown.
- **The agent does not change its own harness.** Settings, hooks, skills and existing gates are off limits to the agent.

## Flow

```
Project level (once)                         Feature level (per PRD feature)
-----------------------------------          -------------------------------------------------
1 Discovery      PRD with features           4 Spec        spec + plan + contract
2 Refinement     features revisited            5 Build       tests first (tester), code (developer)
                 after the architecture      6 Verify      contract evaluation + code review,
3 Architecture   project decisions + ADRs,                 fixes in proportional cycles
                 architecture document         - Human check
  F00 Base       tooling and environment     7 Integrate   merge into the integration branch, done
                 (approved as one proposal)
                                             Release (when the human decides)
                                                           full regression, changelog, version tag, main
```

**Project level**

1. **Discovery.** An analyst-style interview produces the PRD: problem, users, features with acceptance criteria, dependencies and waves. The analyst proposes features the user did not mention and asks instead of inventing.
2. **Refinement.** After the architecture, every feature is revisited: the architecture often changes scope, criteria or dependencies.
3. **Architecture.** An interview produces the project decisions and the architecture document (context, containers, main flows, data). Decisions that are structural, will need explaining later and are expected to last become ADRs **at this point**, not after implementation.
4. **F00 Project base.** Tooling (package manager, lint, format, architecture rules, dead-code detection, test infrastructure, pre-commit, commit checks, CI) and the local environment are always decided through **one proposal document** the user approves in a block, with exceptions. F00 then builds it, with its own contract: the environment starts from zero with one command, the gates run, a sample test passes, the pre-commit hook is active (a bad commit is actually rejected). Product features depend on F00, never contain it.

**Feature level** (one session for the spec, a new one to build and close, so the context stays small)

4. **Spec.** The spec, the plan and the **contract** (the verifiable items the evaluator will check) are written from the PRD feature and the decisions that apply to it. Every requirement in the spec maps to at least one contract item, or says why it does not.
5. **Build.** The tester writes failing tests first. The developer implements until they pass and may not weaken the tester's tests (disagreements go back to the tester and, if needed, to the human).
6. **Verify.** The evaluator checks the contract against the running application. A general reviewer looks at the code (quality, architecture, tests and scope) and a security reviewer joins when the change calls for it; a skeptical verifier confirms each serious finding before it counts. Fixes run in **proportional cycles**: a small local fix re-checks only what it touched; the full cycle runs for large changes and once before the human check.
7. **Human check.** The application is left running. The chat shows only what needs human eyes (visual details, UX, deviations from the spec, what the evaluator could not check); the full script is saved to a file.
8. **Integrate.** `close-feature` records the human check, writes the as-built notes, confirms the feature's ADRs, proposes new gotchas for `AGENTS.md`, merges into the integration branch and marks the feature `done`. When features reach the integration branch through pull requests, `deliver` does the first part and opens the pull request, and `close-feature` runs after the merge.

**Release.** `/release` runs the full regression on the integration branch, writes the changelog and the semantic version from the commit history, waits for human approval, merges into `main` and tags the version.

## Roles

| Role | Does | Cannot |
|---|---|---|
| Analyst | PRD interview, feature proposals | Decide architecture |
| Architect | Architecture interview, project decisions, ADRs | Write product code |
| Tester | Tests before the implementation | Write production code |
| Developer | Implementation until the tests pass | Change tests, contracts, specs or decisions |
| Evaluator | Contract verification against the running app | Change code |
| Reviewer | Findings with evidence | Write anything |
| Fixer | Fixes for evaluation failures and confirmed findings | Change the contract or decisions |
| Orchestrator | Runs the cycle, dispatches roles, checks their results against the git diff | Mark a feature `done` |

Interviews run in the main conversation, because sub-agents cannot talk to the user. Execution roles run as sub-agents with their own context, tools and write rules.

## Feature lifecycle

```
pending → implementing → implemented → verified → done
                              ↘ fail        ↘ merge-blocked
```

- `verified`: the evaluator found the contract satisfied and the review has no blocking findings.
- `done`: only `close-feature` writes it, after the human check.

**Finding severity.** Critical and high findings block and go to the fixer. Medium and low findings with a small, local fix go to the fixer in the same cycle. Anything larger or outside the feature's scope becomes an entry in `docs/tech-debt.md`, decided at close.

## Branches and versions

```
f01-login ──┐
f02-tasks ──┼──► develop ──(/release, human approval)──► main + tag vX.Y.Z
f03-notify ─┘
```

- One branch per feature, created automatically.
- `develop` integrates verified, human-checked features.
- `main` holds released versions only; deployments come from it.
- Projects that prefer trunk-based development set `Integration: trunk` and merge features straight into `main`.

## Decisions and ADRs

- **Technical decisions (TDs)** live in `docs/decisions/`, grouped by feature or `project`, with context, options, the decision, accepted trade-offs and how hard it is to reverse.
- A TD is an **ADR candidate** when it is structural, will need explaining later and is expected to last. Candidates become ADRs when they are decided (`Accepted`), or `Proposed` while they still depend on validation.
- `close-feature` promotes `Proposed` ADRs, records observed consequences and links related ADRs. Changing a decision never rewrites history: a new ADR supersedes or amends the old one.
- Decisions taken during implementation that no TD covers are recorded as `Ruling:` commit trailers and proposed as TDs at close.

## Enforcement layer

| Check | Where | Effect |
|---|---|---|
| Harness protection (settings, hooks, skills, agents; existing gates) | Agent hook, before each write | Blocks |
| Role write rules (least privilege per role) | Agent hook, per role agent | Blocks |
| No `--no-verify`, no config weakening | Agent hooks | Blocks |
| Env files with secrets are not shown or replaced (names only, by `env-names.js`) | Agent hook, before each read or command | Blocks |
| Type errors after an edit | Agent hook, after each edit | Fed back to the agent |
| Commit format | Git `commit-msg` hook | Rejects the commit |
| Lint, format, typecheck, architecture rules, dead code | Pre-commit and gates (built in F00) | Rejects the commit / fails the gate |

## Commits

Conventional Commits in English, with the feature ID as scope and trailers that link commits to roles, findings and decisions. See `core/skills/_shared/commit-format.md`.

## Status

The framework design is stable. Kit v2 implements the whole flow (skills, role agents, hooks, default permissions, installer, validator). The first project to use v2 end to end will measure it against the v1 pilot.
