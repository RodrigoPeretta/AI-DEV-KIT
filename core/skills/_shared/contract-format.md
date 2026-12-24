# Contract format (shared reference)

`contract.md` lists what a feature promises, as observable behavior that someone can check against the running system. `spec-writer` writes it; the tester turns it into tests; the developer treats it as the definition of done; the evaluator verifies it item by item. Nobody in the cycle edits it. A wrong contract goes back to `spec-writer`.

## Structure

```markdown
# Contract: <Feature name>
Size: <N> items (<reason>)        (only above the limit, see Rules)

## Prerequisites
**Runtime:** services, binaries and the browser the items need.
**Data:** what must exist before items run (accounts, records), stated as facts, not as setup steps.
**Files:** fixture files, at the project's fixture path, with their shape. Used by: <item IDs>.
**Configuration:** env vars and settings the items assume.
**External:** network, sandboxes or mocks (omit when none).

## Gates
- **<name>**: `<command>`. <what passing means>
(Prefer the project's single wrapper command when one exists.)
- **kit check**: `node .claude/check.mjs`. Always present: it adds secrets, dependencies and the business rules (each with tests that notice when the code is broken).

## Coverage
| Requirement | Source | Items |
|---|---|---|
| <PRD acceptance criterion, verbatim> | PRD | API-LOGIN-01, UI-LOGIN-01 |
| <spec requirement, e.g. "time zone select is searchable"> | spec 3.2 | UI-ACCOUNT-04 |
| <requirement deliberately not in the contract> | spec 4.1 | — (reason: visual polish, human check) |

## <Surface>            (Service, HTTP API, CLI, UI, Worker, Event, E2E, Manual)
**How to verify:** <one line: how items in this surface are exercised>

### <Capability>        (behavior names, e.g. "Login", not routes or pages)
**Shared given:** <optional precondition shared by the items below>

#### `<SURFACE>-<CAPABILITY>-<NN>`: <short label>
- given: <state before the action>
- when: <one action>
- then:
  - <one observable result>
  - <one observable result>
- notes: <optional; e.g. "subjective: human check">
```

## Rules

- **Coverage is complete.** Every PRD acceptance criterion of the feature **and every requirement in the spec** appears in the Coverage table, with at least one item or an explicit reason for having none. A requirement without either is a contract gap, and the evaluator reports it.
- **Items describe behavior at the feature's boundary**: status codes, responses, screen state, persisted effects visible from outside. They do not test classes, helpers or files.
- **One action per item.** `then` has up to about five bullets, each a single observation. More than that usually means two items.
- **IDs** are `<SURFACE>-<CAPABILITY>-<NN>` with surface codes `SVC`, `API`, `CLI`, `UI`, `WRK`, `EVT`, `E2E`, `MAN`. They are stable: regenerating the contract keeps the IDs of unchanged items.
- **Subjective items** (look and feel) carry `notes: subjective: human check`. The evaluator marks them `MANUAL` and the human check covers them.
- **Appearance is looked at, not measured.** Colors, spacing, gradients, fonts, icons and likeness to a design are one item per screen (`UI-LOOK-<NN>`, with the sizes in its `given`) with `notes: visual: screenshot`: the evaluator captures the screen and compares it with the bullets and the reference image, and the user sees the captures in the human check. Its bullets are the rules of `visual.md` part 3 that apply to that screen, written for it ("the primary action is 'Save', filled; the other actions are outlined", "'Remove' uses the danger style", "name, birth date and document are in one section"). No item measures pixels or fixes a color value. Contrast is one item proven by a unit test over the theme's tokens, not screen by screen. What breaks the use is a normal item: navigation, keyboard, content cut or scrolling sideways, losing what was typed. **Content cut and sideways scrolling are measured against the box, not in pixels**: the page and each region are no wider than the window (`scrollWidth <= clientWidth`), no text runs out of its cell, at the sizes in `given`. A width in pixels depends on the fonts of the machine, and passes on one and fails on CI. The data that pushes the layout (the longest name the rules allow, a long address, a word with no break, a full page of rows) is declared in Prerequisites, so the item does not depend on whatever the database holds.
- **Size has a limit: 40 items.** More than that is usually the same behavior written several times (one item per platform, per screen, per size) or two features in one. Join items that share the action, split the feature, or write the `Size:` line with a reason that is about this feature. Every item is paid when it is written, tested, evaluated, and again in every run of the suite.
- **Prerequisites are forward-looking.** They describe what the finished feature provides, not the current state. Every data or file handle used in an item is declared there, and every declaration is used by some item.
- **Items must be verifiable with this feature and its dependencies.** Behavior that only a later feature can show belongs to that feature's contract.
