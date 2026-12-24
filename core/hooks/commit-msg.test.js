// Tests for commit-msg. Run: node core/hooks/commit-msg.test.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { check } = require('./commit-msg');

const human = { env: {}, root: os.tmpdir() };
const agent = { env: { CLAUDE_CODE_SESSION_ID: 'abc' }, root: os.tmpdir() };
const AGENT_TRAILERS = '\n\nAgent-Role: developer';

const cases = [
  // [description, message, context, expected ok]
  ['human: valid feature commit', 'feat(F01): add login form', human, true],
  ['human: valid with body', 'fix(F02): keep due date on edit\n\nThe form dropped the time zone.', human, true],
  ['human: project scope', 'chore(project): add lint config', human, true],
  ['human: release scope', 'chore(release): v0.1.0', human, true],
  ['human: breaking change marker', 'feat(F03)!: replace polling with SSE', human, true],
  ['human: three-digit feature', 'feat(F104): add export', human, true],
  ['missing scope', 'feat: add login form', human, false],
  ['unknown type', 'feature(F01): add login form', human, false],
  ['bad scope', 'feat(auth): add login form', human, false],
  ['human: linking feature scope', 'docs(F02b): add spec, plan and contract', human, true],
  ['final period', 'feat(F01): add login form.', human, false],
  ['too long header', 'feat(F01): ' + 'a'.repeat(70), human, false],
  ['non-ASCII header (Portuguese)', 'feat(F01): autenticação com bloqueio', human, false],
  ['no blank line before body', 'feat(F01): add login\nbody right away', human, false],
  ['not conventional at all', 'etapa 3 - autenticacao', human, false],
  ['unknown trailer (typo)', 'feat(F01): add login\n\nAgent-Rol: developer', human, false],
  ['git merge message is skipped', "Merge branch 'f01-login' into develop", human, true],
  ['revert message is skipped', 'Revert "feat(F01): add login"', human, true],
  ['fixup is skipped', 'fixup! feat(F01): add login', human, true],
  ['comments are ignored', '# Please enter the commit message\nfeat(F01): add login\n# comment', human, true],
  ['agent: with trailers', 'feat(F01): add login form' + AGENT_TRAILERS, agent, true],
  ['agent: with Finding + Ruling', 'fix(F01): make lockout atomic\n\nWhy.\n\nFinding: R-SEC-01\nRuling: row lock - races - low\nAgent-Role: fixer', agent, true],
  ['agent: missing trailers', 'feat(F01): add login form', agent, false],
  ['agent: Assisted-by is rejected', 'feat(F01): add login form\n\nAgent-Role: developer\nAssisted-by: Claude Code:x', agent, false],
  ['agent: unknown role', 'feat(F01): add login form\n\nAgent-Role: wizard', agent, false],
  ['agent: Co-Authored-By naming the AI', 'feat(F01): add login form\n\nAgent-Role: developer\nCo-Authored-By: Claude <noreply@anthropic.com>', agent, false],
  ['agent: Co-authored-by a person', 'feat(F01): add login form\n\nAgent-Role: developer\nCo-authored-by: Ana <ana@example.com>', agent, true],
  ['AI_DEV_KIT_AGENT=1 also marks an agent', 'feat(F01): add login form', { env: { AI_DEV_KIT_AGENT: '1' }, root: os.tmpdir() }, false],
];

let fail = 0;
for (const [desc, msg, ctx, expected] of cases) {
  const r = check(msg, ctx);
  const ok = r.ok === expected;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ok=${r.ok} (expected ${expected})  ${desc}${!ok && r.errors ? '  ' + r.errors.join(' | ') : ''}`);
}

// Project config overrides the scope pattern.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'adk-cm-'));
fs.mkdirSync(path.join(root, '.claude'));
fs.writeFileSync(path.join(root, '.claude', 'commit-format.json'), JSON.stringify({ scopes: '^(hooks|docs)$' }));
const withCfg = check('feat(hooks): add guard', { env: {}, root }).ok && !check('feat(F01): x', { env: {}, root }).ok;
if (!withCfg) fail++;
console.log(`${withCfg ? 'ok  ' : 'FAIL'}  project config overrides the scope pattern`);

// A team can allow Assisted-by again.
fs.writeFileSync(path.join(root, '.claude', 'commit-format.json'), JSON.stringify({ extraTrailers: ['Assisted-by'] }));
const extra = check('feat(F01): x\n\nAgent-Role: developer\nAssisted-by: Claude Code:m', { env: { CLAUDE_CODE_SESSION_ID: 'x' }, root }).ok;
if (!extra) fail++;
console.log(`${extra ? 'ok  ' : 'FAIL'}  extraTrailers allows Assisted-by`);

// Adopted project: its own style for everybody, trailers for agents only.
fs.writeFileSync(path.join(root, '.claude', 'commit-format.json'), JSON.stringify({ adopted: true }));
const agentEnv = { CLAUDE_CODE_SESSION_ID: 'x' };
const adopted = check('Corrige o cálculo.', { env: {}, root }).ok && !check('Corrige o cálculo.', { env: agentEnv, root }).ok
  && check(['Corrige o cálculo.', '', 'Agent-Role: developer'].join(String.fromCharCode(10)), { env: agentEnv, root }).ok;
if (!adopted) fail++;
console.log(`${adopted ? 'ok  ' : 'FAIL'}  adopted project keeps its own commit style`);
fs.rmSync(root, { recursive: true, force: true });

console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
