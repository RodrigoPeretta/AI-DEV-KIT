# Cheap now, expensive later (shared reference)

Used by `prd-writer`, `architect` and `build`. A small product can grow: more people, more data, another country. **Prepare, do not build**: never add what nobody asked for (sign-up for others, invitations, admin screens, translations), but where two ways cost the same today and one of them avoids a rewrite later, take that one without asking.

## One question, only for a personal product

When the request is for one person ("for me", "personal", a single login), ask once, with the other questions: "Today it is only you. Could other people use it one day?" Recommend "maybe later". The answer goes to the PRD or plan (users and out of scope); the preparation below happens either way.

## The defaults

Apply only those that fit the product. Each one goes to the architecture (or the plan's technical choices) as a decision, with the reason, so that a later session does not "simplify" it away:

| When the product has | Do from the start | Instead of |
|---|---|---|
| Login, even for one person | Every record belongs to its owner's account, and the access rule says "each one sees their own" | "Only this account", or no owner column |
| Choices of a person (platforms, categories, a goal, preferences) | Store them as that person's data | A fixed list in the code or in the configuration |
| Money | Whole cents or a decimal type, with the currency when there can be more than one | Floating point |
| Dates and times | Instants in UTC, the user's time zone for what is shown and for "today" | Local time on the server |
| Texts on the screen | In one place per screen, not repeated in the code | Only when a second language is likely |
| Data from outside (an API, a page) | Keep the external id after the first match | Searching by name every time |

## How to say it

One line in the visible proposal ("prepared for more people later: each record has an owner; nothing else was built for it"), not a discussion. The user can still ask to drop any of them.
