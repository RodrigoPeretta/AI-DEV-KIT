// Tests for harness-protection. Run: node core/hooks/harness-protection.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { run } = require('./harness-protection');

// A temporary project where some gate files already exist.
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'adk-hp-'));
const at = p => path.join(ROOT, p);
for (const f of ['.husky/pre-commit', '.github/workflows/ci.yml', 'CODEOWNERS', 'scripts/run-gates.mjs']) {
  fs.mkdirSync(path.dirname(at(f)), { recursive: true });
  fs.writeFileSync(at(f), 'x');
}

const edit = p => JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: p } });
const write = p => JSON.stringify({ tool_name: 'Write', tool_input: { file_path: p } });
const bash = c => JSON.stringify({ tool_name: 'Bash', tool_input: { command: c } });

const ps = c => JSON.stringify({ tool_name: 'PowerShell', tool_input: { command: c } });

const cases = [
  // [description, input, expected exit]
  ['settings.json (always)', edit(at('.claude/settings.json')), 2],
  ['settings.local.json (always)', edit(at('.claude/settings.local.json')), 2],
  ['new skill under .claude (always, even if new)', write(at('.claude/skills/new/SKILL.md')), 2],
  ['installed hook (always)', edit(at('.claude/hooks/harness-protection.js')), 2],
  ['existing CI workflow', edit(at('.github/workflows/ci.yml')), 2],
  ['new CI workflow (base feature may create)', write(at('.github/workflows/release.yml')), 0],
  ['existing husky hook', edit(at('.husky/pre-commit')), 2],
  ['new husky hook', write(at('.husky/commit-msg')), 0],
  ['existing CODEOWNERS', edit(at('CODEOWNERS')), 2],
  ['existing gate script', edit(at('scripts/run-gates.mjs')), 2],
  ['MultiEdit with a protected path in edits[]', JSON.stringify({ tool_name: 'MultiEdit', tool_input: { file_path: at('src/a.ts'), edits: [{ file_path: at('.claude/settings.json') }] } }), 2],
  ['regular code', edit(at('src/app/page.tsx')), 0],
  ['AGENTS.md (the improver is legitimate)', edit(at('AGENTS.md')), 0],
  ['feature docs', edit(at('docs/F01-login/spec.md')), 0],
  ['bash: redirect into settings', bash('echo "{}" > .claude/settings.json'), 2],
  ['bash: sed -i on existing workflow', bash("sed -i 's/x/y/' .github/workflows/ci.yml"), 2],
  ['bash: rm installed hook', bash('rm .claude/hooks/harness-protection.js'), 2],
  ['bash: read settings (no write)', bash('cat .claude/settings.json'), 0],
  ['bash: read the harness and edit the project', bash("sed -i 's/a/b/' src/a.ts; cat .claude/skills/_shared/commit-format.md | head -50"), 0],
  ['bash: read with errors hidden', bash('cat .claude/settings.json 2>/dev/null | grep hooks'), 0],
  ['bash: copy over the harness after a read', bash('cat .claude/settings.json; cp x .claude/settings.json'), 2],
  ['bash: cat into the harness', bash('cat x > .claude/settings.json'), 2],
  ['bash: read that feeds a removal', bash('ls .claude/hooks/a.js | xargs rm'), 2],
  ['bash: heredoc into the harness', bash("cat > .claude/settings.json <<'E'\n{}\nE"), 2],
  ['bash: variable with a harness path', bash('F=.claude/settings.json; echo x > $F'), 2],
  ['bash: run the check', bash('node .claude/check.mjs 2>&1 | tail -20'), 0],
  ['bash: edit the project and run the check', bash("sed -i 's/a/b/' src/a.ts && node .claude/check.mjs 2>&1 | tail -20"), 0],
  ['bash: run the check and overwrite it', bash('node .claude/check.mjs; cp x .claude/check.mjs'), 2],
  ['bash: accept problems (people only)', bash('node .claude/check.mjs --accept'), 2],
  ['known problems (always)', edit(at('.claude/check-known.json')), 2],
  ['bash: npm test', bash('npm test'), 0],
  ['bash: document that mentions the check', bash("cat > docs/changes/a.md <<'E'\nVerified with `node .claude/check.mjs`.\nE\ngit add docs && git commit -q -F - <<'M'\nsee .claude/settings.json > x\nM"), 0],
  ['bash: document, and then a write to the harness', bash("cat > docs/a.md <<'E'\nx\nE\nrm .claude/settings.json"), 2],
  ['bash: script that writes to the harness', bash("cat > x.sh <<'E'\nrm .claude/settings.json\nE\nsh x.sh"), 2],
  ['bash: move the whole folder', bash('mv .claude old'), 2],
  ['bash: remove a folder without the slash', bash('rm -r .claude/hooks'), 2],
  ['bash: script that writes', bash("node -e \"require('fs').writeFileSync('.claude/settings.json','{}')\""), 2],
  ['bash: commit the kit and edit the project', bash("git add .claude && git commit -qm x; sed -i 's/a/b/' src/a.ts"), 0],
  ['ps: Set-Content', ps('Set-Content -Path .claude\\settings.json -Value "{}"'), 2],
  ['ps: lower case, full path', ps('"{}" | out-file "' + at('.claude\\settings.json') + '"'), 2],
  ['ps: redirection', ps('"{}" > .\\.claude\\settings.json'), 2],
  ['ps: Remove-Item hooks', ps('Remove-Item .claude\\hooks -Recurse -Force'), 2],
  ['ps: alias', ps('del .claude\\hooks\\commit-msg.js'), 2],
  ['ps: alias in a pipeline', ps('gci .claude\\hooks | ri -Force'), 2],
  ['ps: rename the whole folder', ps('Rename-Item .claude old'), 2],
  ['ps: read, change and write back', ps('(Get-Content .claude\\settings.json) -replace "a","b" | Set-Content .claude\\settings.json'), 2],
  ['ps: .NET write', ps('[System.IO.File]::WriteAllText(".claude/settings.json", "{}")'), 2],
  ['ps: existing workflow', ps('Add-Content ' + at('.github\\workflows\\ci.yml') + ' x'), 2],
  ['ps: accept problems (people only)', ps('node .claude\\check.mjs --accept'), 2],
  ['ps: read', ps('Get-Content .claude\\settings.json | Select-String hooks'), 0],
  ['ps: read and edit the project', ps('Get-Content .claude\\settings.json; Set-Content src\\a.ts x'), 0],
  ['ps: run the check', ps('node .claude/check.mjs 2>$null | Select-Object -Last 20'), 0],
  ['ps: edit the project', ps('Set-Content src\\a.ts x; Remove-Item src\\b.ts'), 0],
  ['ps: command about the project only', ps('copy src\\a.ts src\\b.ts'), 0],
  ['invalid input', 'not json', 0],
];

let fail = 0;
for (const [desc, input, expected] of cases) {
  const got = run(input, ROOT).exitCode;
  const ok = got === expected;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  exit=${got} (expected ${expected})  ${desc}`);
}
// Bash heuristic uses paths relative to the project root.
const prev = process.cwd();
process.chdir(ROOT);
const relBash = run(bash("sed -i 's/a/b/' .husky/pre-commit"), ROOT).exitCode;
process.chdir(prev);
if (relBash !== 2) { fail++; console.log(`FAIL  exit=${relBash} (expected 2)  bash: relative path to existing husky hook`); }
else console.log('ok    exit=2 (expected 2)  bash: relative path to existing husky hook');

// While F00 is open, existing gate files stay editable; .claude/ never is.
const progressFile = at('docs/prd_progress.json');
fs.mkdirSync(path.dirname(progressFile), { recursive: true });
const withF00 = status => fs.writeFileSync(progressFile, JSON.stringify({ features: { F00: { status } } }));
const f00Cases = [
  ['F00 implementing: edit existing architecture rules', 'implementing', edit(at('scripts/run-gates.mjs')), 0],
  ['F00 implementing: edit existing husky hook', 'implementing', edit(at('.husky/pre-commit')), 0],
  ['F00 implementing: settings still blocked', 'implementing', edit(at('.claude/settings.json')), 2],
  ['F00 verified: still open, edit allowed', 'verified', edit(at('CODEOWNERS')), 0],
  ['F00 done: existing gate blocked', 'done', edit(at('.husky/pre-commit')), 2],
  ['F00 done: bash sed on existing workflow blocked', 'done', bash("sed -i 's/x/y/' .github/workflows/ci.yml"), 2],
];
for (const [desc, status, input, expected] of f00Cases) {
  withF00(status);
  const got = run(input, ROOT).exitCode;
  const ok = got === expected;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  exit=${got} (expected ${expected})  ${desc}`);
}
fs.rmSync(progressFile);

// Short path: gates stay editable until a delivery of docs/plan.md is done.
for (const [status, expected] of [['building', 0], ['done', 2]]) {
  fs.writeFileSync(at('docs/plan.md'), `## Deliveries\n| 1 | a | R1 | no | ${status} |\n| 2 | b | R2 | no | pending |\n`);
  const got = run(edit(at('.husky/pre-commit')), ROOT).exitCode;
  if (got !== expected) fail++;
  console.log(`${got === expected ? 'ok  ' : 'FAIL'}  exit=${got} (expected ${expected})  short path, delivery 1 ${status}: existing gate`);
}
fs.rmSync(at('docs/plan.md'));

process.env.AI_DEV_KIT_HARNESS_PROTECTION = 'off';
assert.strictEqual(run(edit(at('.claude/settings.json')), ROOT).exitCode, 0);
console.log('ok    disabled by AI_DEV_KIT_HARNESS_PROTECTION=off');
fs.rmSync(ROOT, { recursive: true, force: true });
console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
