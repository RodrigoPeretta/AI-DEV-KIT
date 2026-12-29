# Feature lane: full or light (shared reference)

Every feature of the full path runs in one of two lanes. The ceremony follows the risk of the feature, not the size of the project.

## Full lane is mandatory when any trigger holds

Check the feature in the PRD, the decisions in force and the code it will touch. **One trigger is enough, and then the full lane is not a choice:** the user cannot downgrade it. Name the triggers found.

| Trigger | Examples |
|---|---|
| Data structure | A new or changed migration, table, column, index, constraint, row-level policy or stored function |
| Access | Login, sessions, accounts, roles, permissions, who sees whose data |
| Outside world | A call to an external service, a new endpoint or server function, a new secret or environment variable, a webhook |
| Irreversible or sensitive | Money, deleting user data, import or export of user data, personal data, anything the user cannot undo |
| Rules | A business rule marked High risk (`rules-format.md`), or a change to a rule already in force |
| Foundation | F00, a new dependency, a change to shared configuration, gates, CI or the project guideline |
| Size | More than 8 acceptance criteria in the PRD, or work that will not fit in about 4 small phases |
| Doubt | You cannot tell from the PRD and the code whether a trigger holds |

No trigger: recommend the **light lane**. The user may still choose full.

## What changes in the light lane

| | Full | Light |
|---|---|---|
| Sessions | Spec in one session, build in another | One session |
| Interview | As deep as `Depth` says | One round at most, only what changes what the user sees |
| Documents | `spec.md`, `plan.md`, `contract.md` | The same three, short: plan of at most 3 phases; contract items only for the PRD criteria, the rules and the main error of each flow |
| Tests and code | Tester first, then developer | The same: the separation is what catches most errors |
| Verification | Evaluator on the whole contract, plus the review | The full gate (`node .claude/check.mjs`, which includes the kit check) after the sync and in CI, plus the review (`review-feature`, which adds security only when the diff touches a trigger); no evaluator run |
| Fix cycles | Up to 3, lanes by size | Up to 2; a fix that touches a trigger promotes the feature |
| Human check and close | As always | As always |

## Promotion: light to full, never back

If during the light lane a trigger appears (the developer needs a migration, a new dependency, an external call; a fix touches access), **stop** and tell the user which trigger appeared. The feature moves to the full lane: `spec-writer` completes the documents for it, the evaluator runs the whole contract, and the rest follows the full lane. A feature never moves from full to light.

## Recording

Write `lane` (`full` or `light`) and `lane_reason` (the triggers found, or "no trigger") in the feature's entry in `prd_progress.json`, the line `Lane: <lane> (<reason>)` under the spec's title, and the lane in the journal's status panel. A promotion updates all three and keeps the old value in the reason ("light → full: migration needed").
