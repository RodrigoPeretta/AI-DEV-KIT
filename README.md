# ai-dev-kit

A kit for building software with AI coding agents (Claude Code first) that keeps them on track: interviews instead of guesses, decisions that become constraints, tests before code, a separate evaluator and reviewers, deterministic hooks and human gates where it matters.

> **Status: v2, ready for its first pilot.** The full flow is written: project start, PRD, architecture, project base, feature cycle with role agents, close and release, plus hooks, default permissions, installer and validator. Not yet proven in a real project: the first end-to-end pilot on v2 comes next.

The method behind it is described in [docs/FRAMEWORK.md](docs/FRAMEWORK.md).

## What you get

- **Skills** for each step of the flow: project start, PRD, architecture, research and decisions, spec and contract, implementation with evaluation and review, feature close, release.
- **Role agents** (tester, developer, evaluator, reviewer, fixer) with the minimum tools and write permissions for their job.
- **Hooks** that block what prompts can only ask for: the agent changing its own harness, roles writing outside their area, `--no-verify`, malformed commits.
- **Templates** for `AGENTS.md`, `CLAUDE.md` and `.claude/settings.json` (hooks, attribution, and allow/deny lists for everyday git and the kit's scripts, with destructive commands denied).

The kit is method only. It does not ship a catalog of stacks: each project builds its own (coding guideline, scripts, gates) with help from the kit, which keeps a list of vetted external guidelines per language.

## One entry

Say what you want: "I want a system for...", "fix this", "it also needs to...", "continue". A script computes the situation when the session starts (new or existing project, team, where the work stopped, what is missing) and the `request` skill does the rest without asking about it. **First it solves, then it suggests**: in a project without documentation it offers, once and after the work is done, one page that explains how the project works; ADRs, rules and tests are offered when the work shows the need. Every change leaves a short record in `docs/changes/`.

`/commands` lists the commands by moment (start, day to day, decisions, version), each with when to use it, and says which one to run now in this project.

## One check

`node .claude/check.mjs` says whether the work can be delivered: the project's own tests, types and lint (found by itself, editable in `.claude/check.json`), secrets in what changed, and a warning about vulnerable dependencies. People, the agent and the pull request (`--github` creates the workflow) run the same command. In a project that already had problems, they are recorded and do not block; new ones do, and a fixed one cannot come back.

## Living rules

A business rule that the work touches becomes a numbered line in `docs/rules.md`, and the number goes in the name of its tests. The check then blocks a rule that lost its test, shows every rule that changed, and **puts the tests to the proof**: in a copy of the project it undoes the change and breaks the new code on purpose. A test that keeps passing proves nothing, and blocks.

## A team on different machines

With a GitHub remote and more than one person who can push, `/feature` claims the feature with an issue (`F02 in progress`, assigned to whoever started), and nobody else starts it by accident: asking for a claimed feature stops and says who has it. `/status` shows the project for whoever follows it: progress bars, who is on what and at which stage, what needs attention (a feature left behind, no push for a day, a third fix cycle), what was done, and an estimate of the build time left, from the pace so far and the size of what is missing. A decision that changes someone else's feature (a spec, `/decide`, `/prd-writer refine`) offers a notice to that person, and the spec writer proposes a linking feature when two features of the same wave need each other. `/status`, and the start of `/feature`, show who is on each feature and at which stage (each stage pushes the feature branch); `/feature` with no number never picks one, it shows what can start and suggests, and you start it with `/feature F<ID>`. Asking for a feature someone else has shows a warning on the screen at once, and notices for you arrive as they are opened. With pull requests (`Remote: pr`), `/deliver F<ID>` writes the closing documents and opens the pull request, and `/close-feature F<ID>` finishes after the merge; `/status` reminds when a merged one is waiting. `close-feature` releases the claim and deletes the merged branch, local and remote, without asking. Before a feature starts, before it syncs and before it is merged, the integration branch is brought up to the remote (fast-forward only), so nobody builds on a stale copy. No names to configure; one person or no GitHub, and it stays quiet.

## Two paths

`/start-project` reads your request, however short, and sizes the project:

| | Short path (default) | Full path |
|---|---|---|
| For | small projects and changes in them | several people, many features, research or audit |
| Before code | one round of questions and a one-page plan | PRD, architecture, refinement, project base |
| Building | `/build`: one session, test and code in slices | `/feature`: tester, developer, evaluator, reviewers |
| Following the work | `docs/progress.md`, updated by a hook: each rule and whether it has a test | `/status`; `/kanban` opens the project panel in the browser: summary, board, feature table, tokens by feature and role, timeline, decisions and debt; everything about a feature on click |
| Documents | plan, and an architecture page written from the real code | PRD, architecture, decisions, spec and contract |
| Independent check | one agent, only on deliveries with risk | every feature |

## Install in a project

Requires Node.js 18+ and git.

```
git clone https://github.com/RodrigoPeretta/AI-DEV-KIT.git ai-dev-kit
node ai-dev-kit/install.mjs <project-folder>          # --dry-run to only list
```

- Copies skills, agents and hooks into `<project>/.claude/` and writes `.claude/ai-dev-kit.json` (kit version and installed files).
- Creates `AGENTS.md` and `CLAUDE.md` only if missing. Creates or **merges** `.claude/settings.json` (kit hooks and attribution; backup in `settings.json.bak`).
- Installs the `commit-msg` git hook, or tells you how to wire it if the project already manages hooks (husky).
- Reinstalling updates: kit files that are no longer in the kit are removed from the project.

- A project that **already has code** is adopted: its instructions, commit style and line endings stay, and people's commits are not checked.

`node ai-dev-kit/install.mjs --machine`, once per computer, lets you say "install the kit here" in any project instead of typing the command.

Then open Claude Code in the project folder and say what you want, in your own words.

## Layout

```
install.mjs        install or update the kit in a project
validate.mjs       validate the kit itself (frontmatter, settings, private references, hook tests)
core/
  skills/          one skill per step of the flow; _shared/ holds references used by several skills
  agents/          role agents
  check/           the one check command
  hooks/           agent and git hooks (the enforcement layer)
  templates/       AGENTS.md, CLAUDE.md, settings.json
docs/
  FRAMEWORK.md     the method
```

## Developing the kit

Run `node validate.mjs` before every commit. Commits follow the kit's own format: Conventional Commits in English with a component scope (`hooks`, `install`, `docs`...). See [core/skills/_shared/commit-format.md](core/skills/_shared/commit-format.md).

## Credits

- Three hooks in `core/hooks/ecc/` come from [ECC](https://github.com/affaan-m/ECC) (MIT, license kept in that folder), with small patches marked in the code.
- Ideas borrowed and rewritten: [obra/superpowers](https://github.com/obra/superpowers) (verification before completion, worktree handling, systematic debugging) [mattpocock/skills](https://github.com/mattpocock/skills) (bug diagnosis), and [whawkinsiv/solo-founder-skills](https://github.com/whawkinsiv/solo-founder-skills) and [anthropics/skills](https://github.com/anthropics/skills) (visual rules for screens).

## License

[MIT](LICENSE)
