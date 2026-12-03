// Tests for release-notes.mjs. Run: node core/skills/release/scripts/release-notes.test.mjs
import assert from 'node:assert';
import { parseCommit, nextVersion, changelogSection } from './release-notes.mjs';

let fail = 0;
const check = (desc, fn) => {
  try { fn(); console.log(`ok    ${desc}`); }
  catch (e) { fail++; console.log(`FAIL  ${desc}: ${e.message}`); }
};
const c = (raw, isMerge = false) => ({ ...parseCommit(raw), isMerge });

check('parses type, scope and subject', () => {
  const p = parseCommit('feat(F01): account and login\n\nbody');
  assert.deepStrictEqual([p.type, p.scope, p.subject, p.breaking], ['feat', 'F01', 'account and login', false]);
});
check('breaking via ! and via trailer', () => {
  assert.strictEqual(parseCommit('feat(F03)!: replace polling').breaking, true);
  assert.strictEqual(parseCommit('fix(F02): x\n\nBREAKING CHANGE: api changed').breaking, true);
});
check('first release is 0.1.0', () => {
  assert.strictEqual(nextVersion(null, [c('feat(F00): project base', true)]), '0.1.0');
});
check('feat bumps minor', () => {
  assert.strictEqual(nextVersion('v0.1.0', [c('feat(F02): tasks', true), c('fix(F01): typo')]), '0.2.0');
});
check('only fixes bump patch', () => {
  assert.strictEqual(nextVersion('v1.2.3', [c('fix(F01): typo')]), '1.2.4');
});
check('breaking bumps major after 1.0, minor before', () => {
  assert.strictEqual(nextVersion('v1.2.3', [c('feat(F03)!: sse')]), '2.0.0');
  assert.strictEqual(nextVersion('v0.3.1', [c('feat(F03)!: sse')]), '0.4.0');
});
check('nothing but release commits: no release', () => {
  assert.strictEqual(nextVersion('v0.1.0', [c('chore(release): v0.1.0')]), null);
  assert.strictEqual(nextVersion('v0.1.0', []), null);
});
check('changelog groups feature merges and loose fixes', () => {
  const md = changelogSection('0.2.0', '2026-12-10', [c('feat(F02): tasks', true), c('fix(project): port fallback')]);
  assert.match(md, /## v0\.2\.0 \(2026-12-10\)/);
  assert.match(md, /### Features\n- \*\*F02\*\*: tasks/);
  assert.match(md, /### Fixes\n- \*\*project\*\*: port fallback/);
});

console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
