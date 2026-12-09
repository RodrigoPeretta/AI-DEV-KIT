import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { hotspots, parseLog } from './hotspots.mjs';
import { situation, render, countPeople, missingDocs } from './situation.mjs';

let fail = 0;
const check = (name, fn) => { try { fn(); console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message); } };
const project = (files, commits = []) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adk-sit-'));
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  for (const [p, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), body);
  }
  for (const [name, email] of commits) {
    git('add', '-A');
    git('-c', `user.name=${name}`, '-c', `user.email=${email}`, '-c', 'core.hooksPath=/dev/null', 'commit', '-q', '--allow-empty', '-m', 'x');
  }
  return { dir, git };
};
const A = ['Ana', 'ana@example.com'], B = ['Bob', 'bob@example.com'];

check('empty folder, even with the kit installed', () => {
  const s = situation(project({ '.claude/skills/x/a.mjs': '1', '.claude/ai-dev-kit.json': '{}', 'AGENTS.md': 'x' }).dir);
  assert.deepStrictEqual([s.project, s.kitUncommitted, s.missingDocs, s.dirty], ['empty', true, [], 0]);
});
check('existing code without documents', () => {
  const s = situation(project({ 'src/a.ts': '1', 'src/a.test.ts': '1', '.claude/ai-dev-kit.json': '{"adopted":true}' }, [A]).dir);
  assert.deepStrictEqual([s.project, s.startedWithoutKit, s.testFiles, s.process], ['existing', true, 1, 'none']);
  assert.deepStrictEqual(s.missingDocs, ['architecture']);
});
check('what was already offered is not offered again', () => {
  const s = situation(project({ 'a.py': '1', 'docs/kit.json': '{"offered":{"architecture":"declined"}}' }).dir);
  assert.deepStrictEqual(s.missingDocs, []);
});
check('documents in Portuguese and in other layouts count', () => {
  assert.deepStrictEqual(missingDocs(['doc/Arquitetura.md']), []);
});
check('delicate files: changed and fixed a lot, and in no test', () => {
  const commits = parseLog(['fix: a', 'corrige a', 'add b', 'change b', 'change b', 'mass'].map((m, i) => `\u0001${m}\n\n${i < 2 ? 'src/a.ts' : i < 5 ? 'src/b.ts' : Array.from({ length: 60 }, (_, n) => `src/${n}.ts`).join('\n')}\n`).join(''));
  const top = hotspots(commits, ['src/a.ts', 'src/b.ts', 'src/1.ts', 'src/b.test.ts'], f => (f.includes('test') ? "import './b'" : 'x'));
  assert.deepStrictEqual(top.map(t => [t.file, t.changes, t.fixes, t.inTests]), [['src/a.ts', 2, 2, false], ['src/b.ts', 3, 0, true]]);
});
check('one person and a team', () => {
  assert.strictEqual(situation(project({ 'a.go': '1' }, [A, A]).dir).people, 1);
  const s = situation(project({ 'a.go': '1' }, [A, B]).dir);
  assert.ok(render(s).includes('team, 2 authors'));
});
check('two emails of the same person are one person; bots are nobody', () => {
  assert.strictEqual(countPeople(['Ana|a@x', 'Ana|b@x', 'ana s|b@x', 'dependabot[bot]|d@x']), 1);
});
check('work not merged is reported', () => {
  const p = project({ 'a.go': '1' }, [A]);
  p.git('switch', '-q', '-c', 'fix-x');
  fs.writeFileSync(path.join(p.dir, 'b.go'), '1');
  assert.deepStrictEqual([situation(p.dir).ahead, situation(p.dir).dirty], [0, 1]);
  p.git('add', '-A');
  p.git('-c', 'user.name=a', '-c', 'user.email=a@x', 'commit', '-q', '-m', 'x');
  assert.strictEqual(situation(p.dir).ahead, 1);
});
check('no personal data in the output', () => {
  const s = situation(project({ 'a.go': '1' }, [A, B]).dir);
  assert.ok(!/ana|bob|@example/i.test(render(s) + JSON.stringify(s)));
});
check('repository without commits', () => {
  const s = situation(project({ 'a.go': '1' }).dir);
  assert.deepStrictEqual([s.commits, s.people, s.dirty], [0, 0, 1]);
  assert.ok(render(s).includes('one person'));
});

console.log(fail ? `${fail} failed` : 'all passed');
process.exit(fail ? 1 : 0);
