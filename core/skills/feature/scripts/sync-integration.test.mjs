// Tests for sync-integration.mjs on real temporary repositories. Run: node core/skills/feature/scripts/sync-integration.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { sync } from './sync-integration.mjs';

let failed = 0;
const ok = (name, cond) => { if (!cond) { failed++; console.log('FAIL', name); } else console.log('ok  ', name); };

const sh = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitFor = cwd => args => { try { return { ok: true, out: sh(cwd, ...args) }; } catch (e) { return { ok: false, out: String(e.stderr || e.message) }; } };

// Two clones of one remote: "me" and "other", like two people on two machines.
function setup() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-'));
  const remote = path.join(base, 'remote.git');
  sh(base, 'init', '-q', '--bare', '-b', 'develop', remote);
  const clone = name => {
    const dir = path.join(base, name);
    sh(base, 'clone', '-q', remote, dir);
    for (const [k, v] of [['user.name', name], ['user.email', `${name}@t`], ['commit.gpgsign', 'false'], ['core.hooksPath', '/dev/null']]) sh(dir, 'config', k, v);
    return dir;
  };
  const commit = (dir, file) => { fs.writeFileSync(path.join(dir, file), file); sh(dir, 'add', file); sh(dir, 'commit', '-q', '-m', file); };
  const me = clone('me');
  commit(me, 'base.txt'); sh(me, 'push', '-q', '-u', 'origin', 'HEAD:develop');
  const other = clone('other');
  return { me, other, commit };
}
const head = (dir, ref) => sh(dir, 'rev-parse', ref);

{ // the other person merged: my develop is behind, and I am on it
  const { me, other, commit } = setup();
  commit(other, 'f01.txt'); sh(other, 'push', '-q', 'origin', 'develop');
  const r = sync('develop', gitFor(me));
  ok('behind, on develop: updated', r.code === 0 && head(me, 'develop') === head(other, 'develop'));
  ok('behind: says how many', /1 commit/.test(r.text));
  ok('behind: the file is in the working tree', fs.existsSync(path.join(me, 'f01.txt')));
}
{ // behind while on a feature branch
  const { me, other, commit } = setup();
  sh(me, 'switch', '-q', '-c', 'f03-x');
  commit(other, 'f01.txt'); sh(other, 'push', '-q', 'origin', 'develop');
  const r = sync('develop', gitFor(me));
  ok('behind, on another branch: develop updated', r.code === 0 && head(me, 'develop') === head(other, 'develop'));
  ok('behind, on another branch: current branch untouched', sh(me, 'branch', '--show-current') === 'f03-x' && !fs.existsSync(path.join(me, 'f01.txt')));
}
{ // up to date
  const { me } = setup();
  ok('up to date: code 0', sync('develop', gitFor(me)).code === 0);
}
{ // local commit not pushed
  const { me, commit } = setup();
  commit(me, 'mine.txt');
  const before = head(me, 'develop');
  const r = sync('develop', gitFor(me));
  ok('ahead: code 4, not touched', r.code === 4 && head(me, 'develop') === before && /1 local commit/.test(r.text));
}
{ // diverged
  const { me, other, commit } = setup();
  commit(other, 'f01.txt'); sh(other, 'push', '-q', 'origin', 'develop');
  commit(me, 'mine.txt');
  const before = head(me, 'develop');
  const r = sync('develop', gitFor(me));
  ok('diverged: code 4, not touched', r.code === 4 && head(me, 'develop') === before && /diverged/.test(r.text));
}
{ // no local develop yet (fresh clone on main, for example)
  const { me, other, commit } = setup();
  commit(other, 'f01.txt'); sh(other, 'push', '-q', 'origin', 'develop');
  sh(me, 'switch', '-q', '-c', 'f09-y'); sh(me, 'branch', '-q', '-D', 'develop');
  const r = sync('develop', gitFor(me));
  ok('missing local: created from origin', r.code === 0 && head(me, 'develop') === head(other, 'develop'));
}
{ // no remote
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-solo-'));
  sh(dir, 'init', '-q', '-b', 'develop');
  ok('no remote: nothing to do', sync('develop', gitFor(dir)).code === 0);
}
{ // uncommitted change in the way, on develop
  const { me, other, commit } = setup();
  commit(other, 'f01.txt'); sh(other, 'push', '-q', 'origin', 'develop');
  fs.writeFileSync(path.join(me, 'f01.txt'), 'my draft');
  const before = head(me, 'develop');
  const r = sync('develop', gitFor(me));
  ok('dirty file in the way: code 1, nothing lost', r.code === 1 && head(me, 'develop') === before && fs.readFileSync(path.join(me, 'f01.txt'), 'utf8') === 'my draft');
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
