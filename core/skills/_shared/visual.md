# Visual rules (products with screens)

Screens built by agents come out correct and accessible, but flat: one column of stacked fields, every button the same grey, every area white. This file is the kit's answer, in four parts: a visual direction decided once, page pieces and page models built once, objective rules every screen follows, and a fixed order for reviewing screens. Used by `project-base` (direction, pieces, models), `spec-writer` (screens in the spec, `UI-LOOK` items in the contract) and `evaluator` (checks the items).

## 1. Visual direction (once, in the project base)

Ask one question: what the product is and who uses it, for how long a day. Do not ask about colors or fonts: people react to proposals.

Propose **two or three directions** in plain words, each tied to products the users already know ("open all day by office staff: calm and dense, a cool accent, compact spacing"), each with its palette shown as named hex values. The user picks one. Record it as tokens:

- **Neutrals for the areas:** page background, surface (cards, panels), side menu, border. Neighboring areas are told apart at a glance: by a fill difference of at least 1.15:1 contrast between them, or by a border that reaches 3:1. A unit test over the tokens checks it, next to the text contrast test.
- **One accent:** the primary action, the current menu item, links. Never as a large background.
- **Status colors:** success, warning, danger, info, each with its text color. Used only for status.
- **Type:** one family, two or three weights; a scale where each heading step is clearly larger (at least 1.25 times the step below).
- **Spacing scale, one radius, one shadow** (or none).

The identity can change later, since it is a change of token values. The areas being distinguishable cannot wait: it is part of the first screen.

## 2. Page pieces and page models (once, in F00 or in the feature that adds screens to an existing base)

Pieces every screen is assembled from, next to the base components:

| Piece | What it is |
|---|---|
| Page header | Title, a line of context, status badges, and the page's primary action on the right |
| Section | A titled card that groups related content; the space between sections is larger than the space inside one |
| Form grid | Fields in groups with a heading; short fields (date, document number, phone) side by side on wide screens, one column on a phone |
| Action bar | The form's actions together at the end: the primary last and filled, the others outlined; a destructive action in the danger style |
| Data list | Read-only fields as label and value, two columns on wide screens |
| Empty state | What will appear here and one action to start |

Three **page models**, each with one real page that uses it, listed in the guideline's "Copy from" column:

| Model | Layout |
|---|---|
| List | Header with the create action; filters; table with the main column first; pagination and count; empty state |
| Detail | Header with the name, badges and the edit action; sections as cards; data list; related items in their own section with their actions |
| Form | Header; field groups as sections; errors next to the field; action bar; what was typed survives an error |

A screen that fits none of them (a dashboard, a wizard, a public page) says so in the spec and names its layout.

## 3. Rules every screen follows

Each is checkable by looking at a screenshot:

1. **One primary action per screen.** It is the most prominent element; other actions are outlined or text buttons.
2. **Destructive actions look destructive:** danger style, and a confirmation that names what is lost ("Remove Ana from the team?"). Reversible actions prefer undo.
3. **Groups are visible:** the space between groups is two to three times the space inside a group. Related fields sit in one section.
4. **Areas are told apart:** menu, page background and cards are distinguishable (part 1).
5. **Hierarchy by size:** page title, section title and body are three clearly different sizes; two weights on most screens.
6. **Alignment:** content left-aligned on a shared edge; centered only for empty states and confirmations. Body text lines no wider than about 70 characters.
7. **Color carries meaning:** mostly neutrals, the accent for the primary action and the current place, status colors only for status.
8. **Consistency:** the same header, spacing, buttons and cards on every screen; a new screen reuses the pieces before inventing.
9. **Values are shown formatted:** phone, document numbers, dates and money in the same format the input asks for.
10. **Five states on data screens:** loading (placeholders shaped like the content), empty (part 2), error (what happened and how to fix it, input kept), real content (long names, missing optional fields), and many items (pagination, truncation, counts).
11. **Phone width:** nothing cut or scrolling sideways; side-by-side fields stack.

## 4. Reviewing screens

The evaluator, the human check and a feature that revises screens already built go through a screen in this order, because earlier fixes often solve later ones:

1. Hierarchy: is the eye drawn to the primary action?
2. Grouping, spacing and alignment
3. Color and area separation
4. Typography
5. Consistency with the other screens
6. The five states
7. Phone width

Each finding names its place and the rule, not a feeling: "Order detail, Items section: 'Remove' has the same style as 'Add item' (rule 2)".

**Revising screens already built** is a feature like any other, and nobody has to remember which screens exist. Its spec starts with an **inventory**: every screen of every app, found from the routes; each one opened with realistic data, captured, and reviewed in the order above. The spec shows it as one table (screen, route, findings, needs revision) and the user approves the scope with the spec: the screens with findings. A screen added later by another feature is not in scope by accident.

For each screen in scope, the findings become requirements (`S<n>`), and the contract has one `UI-LOOK` item per screen with the rules as bullets. Behavior does not change: the existing tests stay green.

## Sources

Ideas rewritten from the `beautify` skill of [whawkinsiv/solo-founder-skills](https://github.com/whawkinsiv/solo-founder-skills) (MIT) and the `frontend-design` skill of [anthropics/skills](https://github.com/anthropics/skills).
