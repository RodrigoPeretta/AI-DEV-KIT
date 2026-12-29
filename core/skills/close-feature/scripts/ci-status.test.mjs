// Run: node core/skills/close-feature/scripts/ci-status.test.mjs
import assert from 'node:assert';
import { latest, verdict, notStarted } from './ci-status.mjs';

let n = 0;
const run = (workflowName, conclusion, o = {}) => ({ workflowName, headBranch: 'develop', headSha: 'aaa111', status: conclusion ? 'completed' : 'in_progress', conclusion: conclusion || '', createdAt: `2026-01-01T00:00:${String(59 - n++).padStart(2, '0')}Z`, url: 'u', ...o });
const tests = [
  ['jobs that never started are not a code failure', () => {
    assert.ok(notStarted([{ conclusion: 'failure', steps: [] }, { conclusion: 'skipped', steps: [] }]));
    assert.ok(!notStarted([{ conclusion: 'failure', steps: [{}] }]));
    assert.ok(!notStarted([{ conclusion: 'failure', steps: [] }, { conclusion: 'failure', steps: [{}] }]));
    assert.ok(!notStarted([{ conclusion: 'success', steps: [{}] }]));
    assert.ok(!notStarted([]));
  }],
  ['all green', () => assert.strictEqual(verdict([run('check', 'success'), run('deploy', 'success')]).code, 0)],
  ['an old failure already fixed does not count', () => assert.strictEqual(verdict([run('check', 'success'), run('check', 'failure')]).code, 0)],
  ['a workflow that did not run on the last commit still shows its failure', () => {
    const v = verdict([run('check', 'success', { headSha: 'bbb' }), run('migrations', 'failure'), run('migrations', 'failure'), run('migrations', 'success'), run('migrations', 'failure')]);
    assert.strictEqual(v.code, 1);
    assert.deepStrictEqual(v.failed.map(r => [r.workflowName, r.streak]), [['migrations', 2]]);
  }],
  ['a cancelled run does not hide the failure before it', () => assert.strictEqual(verdict([run('check', 'cancelled'), run('check', 'failure')]).code, 1)],
  ['still running', () => assert.strictEqual(verdict([run('check', null), run('check', 'success')]).code, 2)],
  ['the commit has no run yet', () => assert.strictEqual(verdict([run('check', 'success')], 'ccc').code, 2)],
  ['the commit has runs', () => assert.strictEqual(verdict([run('check', 'success')], 'aaa111').code, 0)],
  ['each branch counts on its own', () => assert.strictEqual(latest([run('check', 'success'), run('check', 'failure', { headBranch: 'f01' })]).length, 2)],
  ['order of the input does not matter', () => { const a = run('check', 'success'), b = run('check', 'failure'); assert.strictEqual(verdict([b, a]).code, 0); }],
];
let fail = 0;
for (const [name, fn] of tests) {
  n = 0;
  try { fn(); console.log(`ok    ${name}`); } catch (e) { fail++; console.log(`FAIL  ${name}: ${e.message}`); }
}
process.exit(fail ? 1 : 0);
