import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detect, problems, compare, passed, staleRefs, secretIn, scanSecrets, vulnerable, baseRef, onlyDocs, twins, ciAdvice } from './check.mjs';

let fail = 0;
const check = (name, fn) => { try { fn(); console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + ' ' + e.message.replace(/\n/g, ' ')); } };
const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check.mjs');
const dirs = [];
for (const k of ['GITHUB_BASE_REF', 'CHECK_BEFORE', 'GITHUB_STEP_SUMMARY', 'CLAUDE_PROJECT_DIR']) delete process.env[k];
const project = files => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adk-check-'));
  dirs.push(dir);
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=a', '-c', 'user.email=a@example.com', '-c', 'core.autocrlf=false', ...a], { stdio: 'pipe', encoding: 'utf8' });
  const put = (p, body) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), body); };
  const commit = () => { git('add', '-A'); git('commit', '-q', '-m', 'x'); };
  git('init', '-q', '-b', 'main');
  for (const [p, b] of Object.entries(files)) put(p, b);
  commit();
  return { dir, git, put, commit, run: (...a) => { const r = spawnSync(process.execPath, [SCRIPT, ...a], { cwd: dir, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; },
    known: () => { try { return JSON.parse(fs.readFileSync(path.join(dir, '.claude/check-known.json'), 'utf8')); } catch { return null; } } };
};
// Built in pieces: a whole one would make this repository look like it leaks a key.
const KEY = 'gh' + 'p_' + 'a1B2'.repeat(9);

check('detects Node, types and the package manager', () => {
  const { dir } = project({ 'package.json': JSON.stringify({ scripts: { test: 'vitest', lint: 'eslint' }, devDependencies: { typescript: '5' } }), 'tsconfig.json': '{}', 'package-lock.json': '{}' });
  const d = detect(dir);
  assert.deepStrictEqual(d.steps.map(s => s.run), ['npm run test', 'npx --no-install tsc --noEmit', 'npm run lint']);
  assert.deepStrictEqual(d.setup.map(s => s.run), ['npm ci']);
});
check('the project\'s own "check" command wins', () => {
  const { dir } = project({ 'package.json': JSON.stringify({ scripts: { check: 'x', test: 'y', lint: 'z' } }) });
  assert.deepStrictEqual(detect(dir).steps.map(s => s.run), ['npm run check']);
});
check('detects .NET with a web front end beside it', () => {
  const { dir } = project({ 'api/App.sln': '', 'api/tests/group/T/T.csproj': '<PackageReference Include="xunit" />', 'web/package.json': JSON.stringify({ scripts: { lint: 'eslint' } }) });
  assert.deepStrictEqual(detect(dir).steps.map(s => `${s.dir}: ${s.run}`), ['web: npm run lint', 'api: dotnet build "App.sln" --nologo', 'api: dotnet test "App.sln" --nologo --no-build']);
});
check('problems: each tool, without line numbers', () => {
  assert.deepStrictEqual(problems('src/a.ts(3,5): error TS1: bad\nsrc/a.ts(9,5): error TS1: bad'), ['src/a.ts: TS1: bad', 'src/a.ts: TS1: bad']);
  assert.deepStrictEqual(problems('C:\\p\\A.cs(3,5): error CS1: bad [C:\\p\\x.csproj]\nC:\\p\\A.cs(3,5): error CS1: bad [C:\\p\\x.csproj]', 'c:\\p'), ['A.cs: CS1: bad']);
  assert.deepStrictEqual(problems('/p/src/a.js\n  1:2  error  bad thing  rule\n  2:2  warning  meh  r2\n\n✖ 2 problems (1 error, 1 warning)\n', '/p'), ['src/a.js: bad thing rule']);
  assert.deepStrictEqual(problems(' FAIL  src/a.test.ts > x > y\n FAIL  src/a.test.ts > x > y'), ['FAIL src/a.test.ts > x > y']);
  assert.deepStrictEqual(problems('  Failed N.T.Name [12 ms]\nFAILED t.py::a - boom\n--- FAIL: TestX (0.0s)\n✖ my test (1.2ms)\n✖ failing tests:'), ['FAIL N.T.Name', 'FAIL t.py::a', 'FAIL TestX', 'FAIL my test']);
  assert.deepStrictEqual(problems('a.py:3:1: F401 unused'), ['a.py: F401 unused']);
});
check('compare: new, old and fixed', () => {
  assert.deepStrictEqual(compare(['a', 'a', 'b'], { a: 1, c: 1 }), { fresh: ['a', 'b'], old: 1, left: { a: 1 } });
});
check('a document that cites files that are gone', () => {
  const doc = 'See `src/a.ts`, `src/gone.ts:12`, [x](src/gone2.cs), `npm run x/y.z w`, `a.ts`, `src/*.ts`, `GET /api/x`.\n```\n`src/in-block.ts`\n```\n';
  assert.deepStrictEqual(staleRefs(doc, f => f === 'src/a.ts'), ['src/gone.ts', 'src/gone2.cs']);
});
check('number of tests', () => {
  assert.strictEqual(passed('      Tests  36 passed (36)'), 36);
  assert.strictEqual(passed('Passed!  - Failed:     0, Passed:     5, Skipped\nPassed!  - Failed: 0, Passed:     7,'), 12);
  assert.strictEqual(passed('ℹ pass 4'), 4);
});
check('secrets: sure, suspicious and neither', () => {
  assert.strictEqual(secretIn('a.ts', `const t = "${KEY}"`)?.level, 'block');
  assert.strictEqual(secretIn('a.ts', `const t = "${KEY}" // check:allow-secret`), null);
  assert.strictEqual(secretIn('a.cs', 'var password = "Zx9!kkq2pl";')?.level, 'suspect');
  assert.strictEqual(secretIn('a.cs', '"Server=x;Password=Zx9kkq2;"')?.level, 'suspect');
  for (const l of ['password: "<your password>"', 'const password = process.env.PASSWORD', 'senha: z.string().min(8)']) assert.strictEqual(secretIn('a.ts', l), null, l);
  assert.strictEqual(secretIn('src/a.test.ts', 'password: "Zx9!kkq2pl"'), null);
});
check('secrets: only what changed, even if removed later; the value is never shown', () => {
  const p = project({ 'old.ts': `"${KEY}"` });
  assert.deepStrictEqual(scanSecrets(p.dir), []);
  p.git('switch', '-q', '-c', 'x');
  p.put('a b.ts', `\nconst t = "${KEY}"\n`); p.commit();
  p.put('a b.ts', 'gone\n'); p.commit();
  const s = scanSecrets(p.dir);
  assert.deepStrictEqual(s.map(x => [x.level, x.at]), [['block', 'a b.ts:2']]);
  assert.ok(!JSON.stringify(s).includes(KEY));
});
check('secrets: a branch with many added lines', () => {
  const p = project({ 'a.ts': '1' });
  p.git('switch', '-q', '-c', 'x');
  p.put('seed.sql', 'insert into t values (1);\n'.repeat(200000)); p.commit();
  assert.deepStrictEqual(scanSecrets(p.dir), []);
});
check('base: a feature branch compares with the integration branch, not main', () => {
  const p = project({ 'a.ts': '1' });
  p.git('switch', '-q', '-c', 'develop'); p.put('docs/prd_progress.json', '{"integration_branch":"develop"}'); p.commit();
  p.git('switch', '-q', '-c', 'f02b-visual');
  assert.strictEqual(baseRef(p.dir), 'develop');
  process.env.CHECK_BEFORE = 'HEAD';
  try { assert.strictEqual(baseRef(p.dir), 'develop'); } finally { delete process.env.CHECK_BEFORE; }
  p.git('switch', '-q', 'develop');
  assert.notStrictEqual(baseRef(p.dir), 'develop');
});
check('same code: only documents changed, never the rules', () => {
  assert.ok(onlyDocs([]));
  assert.ok(onlyDocs(['docs/F02-x/as-built.md', 'AGENTS.md', 'docs/prd_progress.json']));
  assert.ok(!onlyDocs(['docs/rules.md']));
  assert.ok(!onlyDocs(['src/a.ts', 'docs/x.md']));
  assert.ok(!onlyDocs(['.claude/skills/x/SKILL.md']));
});
check('same code: the branch of an up-to-date merge and the commit before a documents push', () => {
  const p = project({ 'a.ts': '1' });
  const sha = r => p.git('rev-parse', r).trim();
  p.git('switch', '-q', '-c', 'f01-x'); p.put('a.ts', '2'); p.commit();
  const tested = sha('HEAD');
  p.put('docs/F01-x/as-built.md', 'x'); p.commit();
  assert.deepStrictEqual(twins(p.dir, tested), [sha('HEAD^')]);
  p.git('switch', '-q', 'main'); p.git('merge', '-q', '--no-ff', '-m', 'merge', 'f01-x');
  assert.deepStrictEqual(twins(p.dir).sort(), [sha('HEAD^2'), sha('HEAD^2^')].sort());
  p.put('b.ts', '1'); p.commit();
  assert.deepStrictEqual(twins(p.dir, tested), []);
});
check('CI advice: what the project workflows miss of item 18', () => {
  const none = project({ 'a.ts': '1' });
  assert.deepStrictEqual(ciAdvice(none.dir), []);
  const old = project({
    '.github/workflows/pr.yml': 'on:\n  pull_request:\npermissions:\n  contents: read\njobs:\n  gate:\n    uses: ./.github/workflows/gate.yml\n',
    '.github/workflows/gate.yml': 'on:\n  workflow_call:\njobs:\n  gate:\n    steps:\n      - run: node .claude/check.mjs --ci\n',
  });
  const a = ciAdvice(old.dir);
  assert.strictEqual(a.length, 2);
  assert.match(a[0], /feature branch pushes/);
  assert.match(a[1], /gate\.yml needs GH_TOKEN/); assert.match(a[1], /pr\.yml needs the permission checks: read/);
  const good = project({
    '.github/workflows/pr.yml': 'on:\n  pull_request:\n  push:\n    branches: ["f*"]\npermissions:\n  contents: read\n  checks: read\njobs:\n  gate:\n    uses: ./.github/workflows/gate.yml\n',
    '.github/workflows/gate.yml': 'on:\n  workflow_call:\njobs:\n  gate:\n    steps:\n      - run: node .claude/check.mjs --ci\n        env:\n          GH_TOKEN: x\n',
  });
  assert.deepStrictEqual(ciAdvice(good.dir), []);
  const gen = project({ 'package.json': JSON.stringify({ scripts: { check: 'x' } }) });
  gen.run('--github');
  assert.deepStrictEqual(ciAdvice(gen.dir), []);
});
check('--steps runs only the steps named; a group runs at the same time', () => {
  const wait = n => `node -e "setTimeout(() => console.log('${n} passed'), 1500)"`;
  const p = project({ '.claude/check.json': JSON.stringify({ language: 'en', steps: [
    { name: 'Fast', run: 'node -e "0"', dir: '.' },
    { name: 'A', run: wait(1), dir: '.', group: 'tests' },
    { name: 'B', run: wait(2), dir: '.', group: 'tests' },
    { name: 'Bad', run: 'node -e "process.exit(3)"', dir: '.' },
  ] }) });
  let r = p.run('--ci', '--steps=Fast');
  assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /Fast/); assert.doesNotMatch(r.out, /Bad|Secrets/);
  const t0 = Date.now();
  r = p.run('--ci', '--steps=A,B');
  assert.strictEqual(r.code, 0, r.out); assert.ok(Date.now() - t0 < 2900, `took ${Date.now() - t0} ms`);
  assert.ok(r.out.indexOf(' A ') < r.out.indexOf(' B '), r.out);
  r = p.run('--ci', '--steps=Fast', '--kit');
  assert.match(r.out, /Secrets/);
  assert.strictEqual(p.run('--ci', '--steps=Nope').code, 1);
  assert.strictEqual(p.run('--ci').code, 1);
  r = p.run('--ci', '--twin');
  assert.strictEqual(r.code, 0); assert.match(r.out, /everything runs/);
});
check('a check script split into its parts in check.json is not a new check', () => {
  const pkg = { scripts: { check: 'npm run check:fast && npm run test:py', 'check:fast': 'node -e 0', 'test:py': 'node -e 0', lint: 'node -e 0' } };
  const p = project({ 'package.json': JSON.stringify(pkg), '.claude/check.json': JSON.stringify({ language: 'en', steps: [
    { name: 'Fast', run: 'npm run check:fast', dir: '.' }, { name: 'Py', run: 'npm run test:py', dir: '.' }] }) });
  assert.doesNotMatch(p.run('--ci').out, /new check found/);
  const q = project({ 'package.json': JSON.stringify(pkg), '.claude/check.json': JSON.stringify({ language: 'en', steps: [
    { name: 'Other', run: 'npm run lint', dir: '.' }] }) });
  assert.match(q.run('--ci').out, /new check found/);
});
check('secrets: files not committed, and .env', () => {
  const p = project({ 'a.ts': '1', '.gitignore': 'ignored.ts' });
  p.put('new.ts', KEY); p.put('ignored.ts', KEY); p.put('.env', 'A=1'); p.put('.env.example', 'A='); p.put('a.ts', KEY);
  assert.deepStrictEqual(scanSecrets(p.dir).map(x => x.at).sort(), ['.env', 'a.ts:1', 'new.ts:1']);
});
check('vulnerable packages', () => {
  assert.strictEqual(vulnerable('npm', { code: 1, out: '{"metadata":{"vulnerabilities":{"high":2,"critical":1}}}' }), 3);
  assert.strictEqual(vulnerable('npm', { code: 1, out: '' }), null);
  assert.strictEqual(vulnerable('dotnet', { code: 0, out: '   > Pkg   1.0  1.0  High  http' }), 1);
});

const LINT = "const fs=require('fs');let n=0;for(const l of fs.readFileSync('code.txt','utf8').split(/\\n/))if(/bad/.test(l)){n++;console.log('code.txt('+n+',1): error X1: '+l)}process.exit(n?1:0)";
const legacy = code => project({ 'lint.js': LINT, 'code.txt': code, 'package.json': JSON.stringify({ scripts: { lint: 'node lint.js' } }) });
check('old problems do not block; new ones do; a fixed one cannot come back', () => {
  const p = legacy('bad one\nbad two\n');
  assert.strictEqual(p.run().code, 0);
  assert.strictEqual(Object.keys(p.known().Lint).length, 2);
  p.commit();
  p.put('code.txt', 'bad one\nbad two\nbad three\n');
  const r = p.run(); assert.strictEqual(r.code, 1); assert.match(r.out, /bad three/); assert.doesNotMatch(r.out, /bad one/);
  p.put('code.txt', 'bad one\n');
  assert.strictEqual(p.run().code, 0); assert.strictEqual(Object.keys(p.known().Lint).length, 1);
  p.put('code.txt', 'bad one\nbad two\n');
  assert.strictEqual(p.run('--ci').code, 1);
});
check('first run with the work already started does not hide its problems', () => {
  const p = legacy('fine\n');
  p.put('code.txt', 'bad mine\n');
  assert.strictEqual(p.run().code, 1); assert.strictEqual(p.known(), null);
});
check('a check that does not run blocks, and is never recorded as old', () => {
  const p = project({ 'package.json': JSON.stringify({ scripts: { test: 'node missing-tool.js' } }) });
  assert.strictEqual(p.run().code, 1); assert.strictEqual(p.known(), null);
});
check('with nothing to run, it does not say that it can be delivered', () => {
  const p = project({ 'a.txt': 'x' });
  assert.doesNotMatch(p.run().out, /CAN BE DELIVERED|PODE ENTREGAR/);
});
check('--ci writes nothing', () => {
  const p = legacy('fine\n');
  assert.strictEqual(p.run('--ci').code, 0); assert.strictEqual(p.git('status', '--porcelain'), '');
});
check('--github creates the workflow once', () => {
  const p = legacy('fine\n');
  assert.strictEqual(p.run('--github').code, 0); assert.strictEqual(p.run('--github').code, 1);
  const wf = fs.readFileSync(path.join(p.dir, '.github/workflows/check.yml'), 'utf8');
  assert.match(wf, /check\.mjs --ci/); assert.match(wf, /checks: read/); assert.match(wf, /GH_TOKEN/);
});
for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
