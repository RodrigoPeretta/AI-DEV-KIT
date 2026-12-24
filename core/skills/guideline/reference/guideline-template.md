# Project guideline template

File: `stack/skills/project-guideline/SKILL.md`. Drop the sections the project does not need.

~~~markdown
---
name: project-guideline
description: "Coding guideline of <project>: Golden Rules, structure, components, errors, data and tests for <stack>. Read it before writing, fixing or reviewing code in this project."
---

# <Project> guideline

Decided TDs and ADRs win over this file; this file wins over external skills.

## Golden Rules

At most 10. Breaking one is a review finding.

| # | Rule | Enforced by |
|---|---|---|
| G1 | <measurable rule> | <gate and command, or "reviewer"> |

## Stack

One line per piece: name, version, link to the official documentation. No tutorials.

## Where things go

| Kind of file | Folder | Copy from |
|---|---|---|
| <page, endpoint, use case, test...> | <path> | <reference file built in F00> |

Layers and what may import what: link the TD and the gate that enforces it.

Shared lists (routes, menu, permissions, API routers, query keys, event kinds, seed): one line each, with the file that collects it and how a feature registers there from its own module. A feature adds its line in name order and never reorders or reformats the list.

## Components (projects with a UI)

- Theme tokens: <file>. Feature code never uses raw colors, sizes or shadows.
- Base components: <list and folder>. Reuse first; extend second; create only when neither works.
- Page pieces and models: <folder>. Every screen uses a page model (list, detail, form) or its spec names another layout. Rules: `.claude/skills/_shared/visual.md`.

## Code

Choices for naming, errors, async, validation and logging. One line each, with a do/don't pair only when the rule is easy to misread.

## Data

Queries, transactions, migrations.

## Tests

Levels, naming, test data, what is mocked.

## More detail

- External skills installed, and when to load each one.
- `reference/<topic>.md`, and when to read it.
~~~

`Copy from` starts empty in a new project. F00 builds the reference files and fills it.
