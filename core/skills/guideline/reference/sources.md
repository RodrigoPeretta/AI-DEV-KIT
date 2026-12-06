# External guideline sources

The kit keeps the **list**; the content is downloaded into each project that needs it. A source enters the list with an author who knows the subject, a license that allows reuse and a pinned commit.

"Partly read" means the main files were read for this list, not every line. Read all of it before installing (guideline skill, step 3).

| Language | Source (pinned commit) | License | Install | Notes |
|---|---|---|---|---|
| C# (web API) | [dotnet/skills](https://github.com/dotnet/skills) `1f140e7`, `plugins/dotnet-aspnetcore/skills/dotnet-webapi` | MIT | Skill, when the project exposes an HTTP API | Official. Partly read |
| C# (EF Core) | same repository, `plugins/dotnet-data/skills/optimizing-ef-core-queries` | MIT | Skill, only with EF Core | Official. Partly read |
| C# (style, tests, security) | [affaan-m/ECC](https://github.com/affaan-m/ECC) `4adeee6`, `rules/csharp` | MIT | No: input for the guideline | Short. Ignore `patterns.md`: it imposes a generic repository and a response envelope, which are architecture decisions |
| React | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) `5a37a63`, `skills/react-best-practices` | MIT, declared in the skill (no LICENSE file) | Skill | Performance rules ordered by impact; partly specific to Next.js. Partly read |
| Node.js | [mcollina/skills](https://github.com/mcollina/skills) `c75d70d`, `skills/node` | MIT | Skill | Recommends running TypeScript by type stripping: a conflict when the project uses a build step or `tsx`. Partly read |
| JavaScript, TypeScript (style) | [affaan-m/ECC](https://github.com/affaan-m/ECC) `4adeee6`, `rules/typescript/coding-style.md` | MIT | No: input for the guideline | Ignore `patterns.md`, as in C# |
| Python (tools) | [astral-sh/claude-code-plugins](https://github.com/astral-sh/claude-code-plugins) `5909ea5`, `plugins/astral/skills/uv` and `ruff` | MIT or Apache-2.0 | Skills, when the project uses `uv` and `ruff` | From the authors of the tools. Partly read |
| Python (style) | none strong enough | - | Research | Start from PEP 8 and the framework's documentation |
