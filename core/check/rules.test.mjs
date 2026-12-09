import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseRules, citedRules, compareRules, breakLine, mutants, isProduct, isTest } from './rules.mjs';

let fail = 0;
const check = (name, fn) => { try { fn(); console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' ' + e.message.replace(/\n/g, ' ').slice(0, 1500)); } };
const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check.mjs');
for (const k of ['GITHUB_BASE_REF', 'CHECK_BEFORE', 'GITHUB_STEP_SUMMARY', 'CLAUDE_PROJECT_DIR', 'NODE_TEST_CONTEXT']) delete process.env[k];

check('rules of a document', () => {
  const { rules, twice } = parseRules('# Rules\n\n- **R1.** One thing.\n- R2. Two.\n* **R3**: Three\n- **R2.** Again.\nSee R9.\n');
  assert.deepStrictEqual([Object.keys(rules), twice], [['1', '2', '3'], ['2']]);
});
check('a plan asks for tests only of what is done', () => {
  const plan = '## Rules\nR1. a\nR2. b\nR3. c\n\n## Deliveries\n| # | D | Rules | Risk | Status |\n|---|---|---|---|---|\n| 1 | x | R1-R2 | no | done |\n| 2 | y | R3 | no | pending |\n';
  assert.deepStrictEqual(Object.keys(parseRules(plan, true).rules), ['1', '2']);
});
check('tests that cite rules, by name only', () => {
  assert.deepStrictEqual(citedRules(["it('R7: refuses', () => {\n// R8 comment\nit.skip('R9: off')\nconst x = 'R10';", 'public void R11_Refuses()', 'def test_R12_x():', 'public async Task R13_A()']), { 7: 1, 11: 1, 12: 1, 13: 1 });
});
check('what changed between two lists', () => {
  const b = { rules: { 1: 'a (`src/x.ts`)', 2: 'b', 3: 'c', 4: 'd' }, cited: { 1: 1, 2: 1, 3: 2, 4: 1 }, twice: [] };
  const n = { rules: { 1: 'a (`src/y.ts`)', 2: 'B!', 3: 'c', 5: 'e' }, cited: { 1: 1, 2: 1, 3: 1 }, twice: [] };
  const r = compareRules(b, n);
  assert.deepStrictEqual([r.added, r.changed, r.removed, r.fewer, r.orphan], [['5'], ['2'], ['4'], ['3'], ['5']]);
});
check('a rule whose last test was erased', () => {
  assert.deepStrictEqual(compareRules({ rules: { 1: 'a' }, cited: { 1: 1 } }, { rules: { 1: 'a' }, cited: {}, twice: [] }).orphan, ['1']);
});
check('ways of breaking a line', () => {
  const ways = l => breakLine(l).map(m => m.line.trim());
  assert.deepStrictEqual(ways('  checkLate(tx, id);'), [';']);
  assert.ok(ways('if (a <= limit(b)) throw new E("x < y");').includes('if (false) throw new E("x < y");'));
  assert.ok(ways('if (a <= b) return;').includes('if (a < b) return;'));
  assert.ok(ways('  .ErroSe(Valor > Limite && Recibo is null, Campos.Recibo,').includes('.ErroSe(false && Recibo is null, Campos.Recibo,'));
  assert.ok(ways('if (a < b) throw x;').includes('if (a <= b) throw x;'));
  assert.ok(ways('return 30;').includes('return 31;') && ways('total = a + b;').includes('total = a - b;'));
  assert.ok(!ways('throw new E("a && b");').length);
  for (const l of ['await db.delete(x);', 'while (a < b) {', 'sendMail(user);', 'console.log(a < b);', '// a < b', 'checkLate(x); // check:not-a-rule', 'fs.rmSync(a);']) assert.deepStrictEqual(ways(l), [], l);
});
check('the sample is spread', () => {
  const lines = Array.from({ length: 40 }, (_, n) => ({ file: 'a', n, text: 'return a <= b;' }));
  const m = mutants(lines, 10).map(x => x.n);
  assert.ok(m.length === 10 && m.at(-1) > 30);
});
check('what is product code', () => {
  assert.deepStrictEqual(['src/a.ts', 'src/A.cs', 'src/a.test.ts', 'src/A.tsx', 'vite.config.ts', 'api/Testes/A.cs', 'api/X.Tests/A.cs'].map(isProduct), [true, true, false, false, false, false, false]);
  assert.ok(isTest('testes/a.py') && isTest('a/Foo.Tests/XTests.cs'));
});

// ------------------------------------------------------------ whole check, in real projects
const dirs = [];
const CODE = "export function renew(loan, today) {\n  return { ...loan, due: today + 7 };\n}\n";
const LOCK = "export function renew(loan, today) {\n  if (loan.due < today) throw new Error('late');\n  return { ...loan, due: today + 7 };\n}\n";
const T = body => `import test from 'node:test';\nimport assert from 'node:assert';\nimport { renew } from '../src/renew.mjs';\n${body}`;
const HAPPY = "test('R1: in time renews', () => assert.equal(renew({ due: 5 }, 3).due, 10));\n";
const project = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adk-rules-test-'));
  dirs.push(dir);
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=a', '-c', 'user.email=a@example.com', '-c', 'core.autocrlf=false', ...a], { stdio: 'pipe', encoding: 'utf8' });
  const put = (p, b) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), b); };
  git('init', '-q', '-b', 'main');
  put('package.json', JSON.stringify({ type: 'module', scripts: { test: 'node --test' } }));
  put('src/renew.mjs', CODE); put('tests/renew.test.mjs', T(HAPPY)); put('docs/rules.md', '- **R1.** Who is in time renews.\n');
  git('add', '-A'); git('commit', '-q', '-m', 'x'); git('switch', '-q', '-c', 'work');
  return { dir, git, put, run: () => { const r = spawnSync(process.execPath, [SCRIPT, '--ci'], { cwd: dir, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; } };
};
const RULES = '- **R1.** Who is in time renews.\n- **R2.** Who is late cannot renew.\n';
const GOOD = "test('R2: late is refused', () => { assert.throws(() => renew({ due: 2 }, 3), /late/); renew({ due: 3 }, 3); });\n";
const WEAK = "test('R2: late is refused', () => assert.equal(renew({ due: 5 }, 3).due, 10));\n";
const temps = () => fs.readdirSync(os.tmpdir()).filter(f => /^adk-rules-(?!test)/.test(f)).length;

check('nothing about rules changed: no proof, no noise', () => { const r = project().run(); assert.strictEqual(r.code, 0, r.out); assert.doesNotMatch(r.out, /R1/); });
check('new rule, good test', () => {
  const before = temps(), p = project(); p.put('src/renew.mjs', LOCK); p.put('tests/renew.test.mjs', T(HAPPY + GOOD)); p.put('docs/rules.md', RULES);
  const r = p.run(); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /R2: (tests noticed|os testes perceberam)/);
  assert.strictEqual(fs.readFileSync(path.join(p.dir, 'src/renew.mjs'), 'utf8'), LOCK); assert.strictEqual(temps(), before);
});
check('new rule, weak test: the lock can be taken away', () => {
  const p = project(); p.put('src/renew.mjs', LOCK); p.put('tests/renew.test.mjs', T(HAPPY + WEAK)); p.put('docs/rules.md', RULES);
  const r = p.run(); assert.strictEqual(r.code, 1, r.out); assert.match(r.out, /src\/renew\.mjs:2/);
});
check('new rule without a test', () => { const p = project(); p.put('docs/rules.md', RULES); assert.strictEqual(p.run().code, 1); });
check('the test of a rule was erased', () => {
  const p = project(); p.put('tests/renew.test.mjs', T("test('other', () => {});\n"));
  const r = p.run(); assert.strictEqual(r.code, 1); assert.match(r.out, /R1/);
});
check('rule changed on purpose: passes, and is shown', () => {
  const p = project(); p.put('src/renew.mjs', CODE.replace('7', '9')); p.put('tests/renew.test.mjs', T(HAPPY.replace('10', '12'))); p.put('docs/rules.md', '- **R1.** Who is in time renews for 9 days.\n');
  const r = p.run(); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /for 9 days/); assert.match(r.out, /(before|antes): Who is in time renews\./);
});
check('rule changed, but its test is the same as before', () => {
  const p = project(); p.put('src/renew.mjs', LOCK); p.put('docs/rules.md', '- **R1.** Only who is in time renews.\n');
  assert.strictEqual(p.run().code, 1);
});
check('same number twice', () => { const p = project(); p.put('docs/rules.md', '- **R1.** a\n- **R1.** b\n'); assert.strictEqual(p.run().code, 1); });
for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
