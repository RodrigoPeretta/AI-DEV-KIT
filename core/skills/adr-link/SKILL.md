---
name: adr-link
description: "Links the project's ADRs to each other: finds dependencies (an ADR that only exists because of another), related decisions in the same area, and supersede chains, and writes them both ways in the ADRs' frontmatter plus an index in docs/adrs/README.md. Invoked after adr-generate by architect, research, decide and close-feature; can be invoked directly ('/adr-link'). Do NOT use to write or change the content of a decision (adr-generate)."
---

# ADR Link

## Input

Nothing (all ADRs), or a list of new ADR IDs to link against the rest.

## Procedure

1. Read the frontmatter and Context/Decision of every `docs/adrs/ADR-*.md`, and the TDs they reference.
2. Find relationships, strongest signal first:
   - **supersedes**: already explicit in frontmatter; check both sides agree;
   - **depends_on**: the ADR's decision only makes sense because of another (an ORM choice depends on the database choice). The TDs' Context ("depends on <slug>/TD-NN") is the best evidence;
   - **relates_to**: same area, no dependency (two security decisions). Do not use it to hide a real dependency.
3. Write each relationship on **both** ADRs (`depends_on` on one side means the other appears in the first one's list; `relates_to` is symmetric). Change only the frontmatter lists.
4. Regenerate `docs/adrs/README.md`: a table of all ADRs (ID, title, status, decision ref, features) and a Mermaid graph of `depends_on` and `supersedes`.

## Rules

- Never change an ADR's content, only its relationship lists.
- Precision over recall: no link without evidence in the ADRs or TDs.
