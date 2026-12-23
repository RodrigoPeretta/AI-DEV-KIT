// Tests for branch-cleanup.mjs on real temporary repositories. Run: node core/skills/close-feature/scripts/branch-cleanup.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { cleanup } from './branch-cleanup.mjs';

let failed = 0;
const ok = (name, cond) => { if (!cond) { failed++; console.log('FAIL', name); } else console.log('ok  ', name); };

const sh = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitFor = cwd => args => { try { return { ok: true, out: sh(cwd, ...args) }; } catch (e) { return { ok: false, out: String(e.stderr || e.message) }; } };

function setup() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cleanup-'));
  const remote = path.join(base, 'remote.git');
  const work = path.join(base, 'work');
  sh(base, 'init', '-q', '--bare', '-b', 'develop', remote);
  sh(base, 'clone', '-q', remote, work);
  for (const [k, v] of [['user.name', 't'], ['user.email', 't@t'], ['commit.gpgsign', 'false'], ['core.hooksPath', '/dev/null']]) sh(work, 'config', k, v);
  const commit = (file, msg) => { fs.writeFileSync(path.join(work, file), msg); sh(work, 'add', file); sh(work, 'commit', '-q', '-m', msg); };
  commit('a.txt', 'base'); sh(work, 'push', '-q', 'origin', 'HEAD:develop');
  return { work, commit };
}
const remoteHas = (work, b) => sh(work, 'ls-remote', '--heads', 'origin', b) !== '';
const localHas = (work, b) => gitFor(work)(['rev-parse', '--verify', '-q', `refs/heads/${b}`]).ok;

{ // merged with a merge commit, pushed
  const { work, commit } = setup();
  sh(work, 'switch', '-q', '-c', 'f01-x'); commit('b.txt', 'feat'); sh(work, 'push', '-q', '-u', 'origin', 'f01-x');
  sh(work, 'switch', '-q', 'develop'); sh(work, 'merge', '-q', '--no-ff', 'f01-x', '-m', 'merge'); sh(work, 'push', '-q', 'origin', 'develop');
  const r = cleanup('f01-x', 'develop', { git: gitFor(work), gh: null });
  ok('merged: code 0', r.code === 0);
  ok('merged: remote deleted', !remoteHas(work, 'f01-x'));
  ok('merged: local deleted', !localHas(work, 'f01-x'));
}
{ // a commit pushed after the merge
  const { work, commit } = setup();
  sh(work, 'switch', '-q', '-c', 'f02-y'); commit('c.txt', 'feat'); sh(work, 'push', '-q', '-u', 'origin', 'f02-y');
  sh(work, 'switch', '-q', 'develop'); sh(work, 'merge', '-q', '--no-ff', 'f02-y', '-m', 'merge'); sh(work, 'push', '-q', 'origin', 'develop');
  sh(work, 'switch', '-q', 'f02-y'); commit('d.txt', 'late'); sh(work, 'push', '-q', 'origin', 'f02-y'); sh(work, 'switch', '-q', 'develop');
  const r = cleanup('f02-y', 'develop', { git: gitFor(work), gh: null });
  ok('late commit: code 4 (kept)', r.code === 4);
  ok('late commit: remote kept', remoteHas(work, 'f02-y'));
  ok('late commit: local kept', localHas(work, 'f02-y'));
  ok('late commit: says why', r.lines.some(l => /1 commit\(s\) not in develop/.test(l)));
}
{ // squash-merged pull request: not an ancestor, but the PR head is the branch's last commit
  const { work, commit } = setup();
  sh(work, 'switch', '-q', '-c', 'f03-z'); commit('e.txt', 'feat'); sh(work, 'push', '-q', '-u', 'origin', 'f03-z');
  const head = sh(work, 'rev-parse', 'HEAD');
  sh(work, 'switch', '-q', 'develop'); sh(work, 'merge', '-q', '--squash', 'f03-z'); sh(work, 'commit', '-q', '-m', 'squash'); sh(work, 'push', '-q', 'origin', 'develop');
  const gh = args => args[0] === 'pr' ? JSON.stringify([{ headRefOid: head }]) : null;
  const r = cleanup('f03-z', 'develop', { git: gitFor(work), gh });
  ok('squash PR: remote deleted', !remoteHas(work, 'f03-z'));
  ok('squash PR: local kept with the safe command', localHas(work, 'f03-z') && r.lines.some(l => /git branch -D f03-z/.test(l)));
  const noPr = setup();
  sh(noPr.work, 'switch', '-q', '-c', 'f04-w'); noPr.commit('f.txt', 'feat'); sh(noPr.work, 'push', '-q', '-u', 'origin', 'f04-w');
  sh(noPr.work, 'switch', '-q', 'develop'); sh(noPr.work, 'merge', '-q', '--squash', 'f04-w'); sh(noPr.work, 'commit', '-q', '-m', 'squash'); sh(noPr.work, 'push', '-q', 'origin', 'develop');
  const r2 = cleanup('f04-w', 'develop', { git: gitFor(noPr.work), gh: () => '[]' });
  ok('squash without a merged PR: remote kept', remoteHas(noPr.work, 'f04-w') && r2.code === 4);
}
{ // protected names and the current branch
  const { work } = setup();
  ok('protected: develop never deleted', cleanup('develop', 'develop', { git: gitFor(work), gh: null }).code === 4 && remoteHas(work, 'develop'));
  ok('protected: main never deleted', /protected/.test(cleanup('main', 'develop', { git: gitFor(work), gh: null }).lines[0]));
  sh(work, 'switch', '-q', '-c', 'f05-v');
  const r = cleanup('f05-v', 'develop', { git: gitFor(work), gh: null });
  ok('current branch: kept', localHas(work, 'f05-v') && r.lines.some(l => /current branch/.test(l)));
}
{ // never pushed
  const { work, commit } = setup();
  sh(work, 'switch', '-q', '-c', 'f06-u'); commit('g.txt', 'feat');
  sh(work, 'switch', '-q', 'develop'); sh(work, 'merge', '-q', '--no-ff', 'f06-u', '-m', 'merge');
  const r = cleanup('f06-u', 'develop', { git: gitFor(work), gh: null });
  ok('local merge not pushed yet: local deleted (in develop)', !localHas(work, 'f06-u') && r.code === 0);
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
