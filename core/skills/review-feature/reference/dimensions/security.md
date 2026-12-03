# Dimension: Security

**Trigger** — this dimension runs whenever the diff touches any of: authentication or sessions; authorization checks; user input handling (forms, query/body params, uploads); database queries; file-system paths; external calls (HTTP, email, webhooks, notifications); cryptography or hashing; secrets, tokens, cookies, environment variables. (Same trigger list as the ECC `orch-pipeline`; the orchestrator matches it against the diff text and paths.)

Check (OWASP Top 10 as the map):

- **Broken access control** — every read/write of a user-owned resource filters by the authenticated owner (IDOR); server-side checks, not only hidden UI; role checks where the PRD implies roles.
- **Authentication and sessions** — password hashing per the decided TD; session/token in the transport the TD decided (httpOnly, Secure, SameSite); logout invalidates; no session fixation; rate limiting on login/reset where the PRD or a TD requires it.
- **Injection** — raw SQL or query building with user input; command execution; template injection; unsafe HTML rendering (`dangerouslySetInnerHTML` and equivalents) with user content (XSS).
- **Input validation** — validated on the server with the project's schema library; size/type limits; mass assignment (spreading the request body into the model).
- **Secrets** — secrets in code, in client bundles, in logs or error messages; `.env` values exposed through public env prefixes.
- **Sensitive data exposure** — returning password hashes, tokens or other users' data in responses; verbose errors with stack traces to the client.
- **CSRF / CORS** — state-changing endpoints protected per the framework's mechanism; CORS not wide open.
- **External calls** — SSRF via user-controlled URLs; webhook/notification endpoints without verification.
- **Dependencies** — new dependencies that are unmaintained or have known CVEs (the CI scan is the guarantee; flag obvious cases).

Severity: exploitable by an ordinary user → CRITICAL; exploitable under plausible conditions → HIGH; hardening gap → MEDIUM. Every CRITICAL/HIGH needs `proof` that describes the attack path concretely ("user B sends PATCH /api/tasks/<A's id> and the handler updates it because ...").
