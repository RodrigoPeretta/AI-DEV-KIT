# Architecture document template

File: `docs/architecture.md`, in the document language. Omit a section only when it really does not apply, and say so in one line.

~~~markdown
# Architecture: <Product name>

_Last updated: YYYY-MM-DD. Decisions: `docs/decisions/technical-decisions-architecture.md`. ADRs: `docs/adrs/`._

## 1. Context and goals
What the system does, for whom, and the qualities that shape the architecture (from the PRD goals).

## 2. Overview
The shape of the system in one paragraph, then the context and containers diagram.

```mermaid
flowchart LR
  user([User]) --> web[Web app]
  web --> db[(Database)]
  worker[Worker] --> db
```

## 3. Components
| Component | Responsibility | Talks to | Decisions |
|---|---|---|---|

## 4. Main flows
One subsection per critical flow: a short description and a sequence diagram.

## 5. Conceptual data model
Main entities, ownership and relationships (no column lists). Optional ER diagram.

## 6. Public interfaces
Routes, events and jobs at "what and who" level.

## 7. Cross-cutting concerns
Security boundaries, identity, configuration and secrets, logging and errors, performance.

## 8. Delivery
Where it runs and how it gets there (or "local only for now").

## 9. Risks and open questions
| Risk | Impact | Mitigation or "accepted" |
|---|---|---|

## 10. Decisions index
| Ref | Decision | ADR |
|---|---|---|
~~~
