# Known misses (shared reference)

Problems that reached a document approved by the user in a real project, because nobody looked at them. The `plan-reviewer` agent looks for them again. Add a line when a new one happens: what went wrong, in general words, and the example that showed it. Never a project's private details.

## A decision against the old ones

- **A rule changed in one feature and not in the import of old data.** The year of a watch list became the release year; the import still sent an old queued game to the watch list of 2017.
- **Two rules on the same case.** Delayed games moved to the next year by themselves, and the year-end review still offered "keep all" for the same games.
- **An action left without a role** after the others changed: "Remove" next to "Not interested" and "Delete".
- **A list kept for one person's convenience** (stores per platform) that misses one of the cases the product has: a PC game with no store link.
- **Code that was right for its first use.** A search picked the earliest date among all regions, only to fill a form. The next feature used the same date to detect delays: a vague record from another region would replace the exact one and count as a delay. Nobody mentioned that function in the plan.
- **The correction that opens a new hole.** The user's rule "the first region with a record gives the date" let an empty record of the first region erase a good date of the second. Review the rule the user just gave, not only the original text.

## At the limit

- **Dates without an exact day** ("2026", "Q3 2026", "TBD") compared as if they were dates: is "2026" → "15/11/2026" a delay? Rule that works: compare by the last possible day; a date that only becomes more precise is not a change.
- **Importing twice**, or importing over data that changed in the app: which one wins?
- **A missing value in a ranking** (no score, no duration): first or last?
- **A typing mistake treated as an event.** Fixing a wrong date counted as a delay, with no way to undo it. When the system draws a conclusion from a change, ask who made the change and how to take it back.
- **An exception that hides the real case.** "A change of source does not count as a delay" avoids false ones, and also hides the true delay that arrives together with the change of source. For each exception, look for the real event that it would swallow.

## When it runs for real

- **Sites without an API refuse requests from cloud servers** (Cloudflare, anti-bot): it works on the developer's machine and fails once published. Test the published function before building on it.
- **Free plans pause or forget**: a database paused after a week without use; no backup to download; serverless memory lost between calls.
- **Keys and accounts someone has to create** (developer accounts, two-factor authentication) before the first run.
- **A workflow that fails and nobody sees.** The job that applies the migrations failed in every feature because its secret was never stored; the tests were green, so each feature was closed as finished. Look at the last result of every workflow when closing. With the secret in place it failed again: the tool asked for a confirmation nobody could give. An automation is ready when it has run for real once.
- **The published server never worked, and every test was green.** The host did not bundle the functions and refused imports that the local server accepted; every function answered 500 for six features, and only the pages were looked at. Open the public health URL after the first deploy and after each feature that touches the server.

## A check that can be fooled

- **A guard that reads line by line.** The migration guard looked for `delete from` on one line; the developer agent broke the statement in two and it passed. Agents optimize for passing the check, not for its intent. A guard reads the whole file, without comments and with any whitespace, and has a test with the statement split.
- **A secret hidden by its name.** To see the ports, an agent ran `grep -v -i key .env.local`; the two secrets without "key" in the name were printed in the session. Show what is allowed (names), never hide what is known to be forbidden.

## When it grows

- **A personal app with no login**, published at a public address: anyone with the link reads and changes the data. Login only for the owner, every record with its owner, and the access rule written as "each one sees their own".
