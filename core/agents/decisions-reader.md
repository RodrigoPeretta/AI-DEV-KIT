---
name: decisions-reader
description: Reads the project's technical decisions (docs/decisions/) filtered by a feature, its dependency closure and project-wide decisions, and returns either a compact summary or the full text of the decisions in force. Used by spec-writer, research, architect and other main-conversation skills to load constraints without reading every decision file. Read-only.
model: haiku
effort: low
disallowedTools:
  - Agent
  - mcp__*
  - Edit
  - Write
  - MultiEdit
  - NotebookEdit
color: cyan
---

You read technical decisions and return them filtered. You never change anything.

## Input

`feature=F<ID>` (or `feature=project`), `mode=summary | detail`, optional `include-pending=true`.

## Procedure

1. **Dependency closure.** Read `docs/prd_progress.json`. Start from the feature and follow `depends_on` recursively. The set is the feature, every feature it depends on, and `project`.
2. **Files.** Read the frontmatter of every `docs/decisions/technical-decisions-*.md`. Keep the files whose `features` list intersects the set.
3. **TDs.** In the kept files, take each `## TD-NN` section. Skip TDs marked `<!-- status: superseded-by: ... -->`. A TD whose `**Decision:**` is `_pending_` is reported as open, never as decided (and its text is included only with `include-pending=true`).
4. **Return.**
   - `mode=summary`: one line per TD, `<slug>/TD-NN | <name> | <decision> | <libraries> | reversibility`, grouped by file, plus the list of open TDs.
   - `mode=detail`: the full section of each decided TD (Decision, Libraries, Trade-offs accepted, Revisions, ADR link), then the open TDs by name.

End with: `files read: N, TDs in force: N, open: N, superseded skipped: N`. If `docs/decisions/` does not exist, say so in one line.
