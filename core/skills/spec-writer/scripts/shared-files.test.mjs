// Run: node core/skills/spec-writer/scripts/shared-files.test.mjs
import assert from 'node:assert';
import { parseLog, sharedLists, openOverlap, planPaths, report } from './shared-files.mjs';

const log = commits => commits.map(([s, ...f]) => `\u0001${s}\n${f.join('\n')}\n`).join('');

const tests = [
  ['a file changed by three features is a shared list', () => {
    const c = parseLog(log([['feat(F01): a', 'src/router.tsx', 'src/a.ts'], ['feat(F03): b', 'src/router.tsx'], ['fix(F04): c', 'src/router.tsx'], ['feat(F04): d', 'src/a.ts']]));
    assert.deepStrictEqual(sharedLists(c), [{ file: 'src/router.tsx', features: ['F01', 'F03', 'F04'] }]);
  }],
  ['with many features, a shared list is one at least half of them changed', () => {
    const c = parseLog(log([...'12345678'].map(n => [`feat(F0${n}): x`, 'own/f' + n + '.ts', ...(n <= '3' ? ['three.ts'] : []), ...(n <= '4' ? ['four.ts'] : [])])));
    assert.deepStrictEqual(sharedLists(c).map(x => x.file), ['four.ts']);
  }],
  ['commits without a feature scope, docs and lock files do not count', () => {
    const c = parseLog(log([['chore(project): x', 'src/r.ts'], ['feat(F01): a', 'docs/PRD.md', 'package-lock.json'], ['feat(F02): b', 'docs/PRD.md', 'package-lock.json'], ['feat(F03): c', 'docs/PRD.md', 'package-lock.json']]));
    assert.deepStrictEqual(sharedLists(c), []);
  }],
  ['linking features count as their own (F01b)', () => {
    const c = parseLog(log([['feat(F01): a', 'x/y.ts'], ['feat(F01b): b', 'x/y.ts'], ['feat(F02): c', 'x/y.ts']]));
    assert.deepStrictEqual(sharedLists(c)[0].features, ['F01', 'F01b', 'F02']);
  }],
  ['Windows line endings', () => assert.deepStrictEqual(parseLog(log([['feat(F01): a', 'a/b.ts']]).replace(/\n/g, '\r\n'))[0].files, ['a/b.ts'])],
  ['open branches: who else changes each file', () => {
    const o = openOverlap([{ feature: 'F04', files: ['src/router.tsx', 'docs/x.md'] }, { feature: 'F05', files: ['src/router.tsx', 'src/b.ts'] }]);
    assert.deepStrictEqual(o, [{ file: 'src/b.ts', by: ['F05'] }, { file: 'src/router.tsx', by: ['F04', 'F05'] }]);
  }],
  ['the plan keeps only the files it names', () => {
    const plan = planPaths('Phase 1: edit `frontend/src/router.tsx` and `./backend/config/api.py`; see `AGENTS.md`.');
    assert.deepStrictEqual([...plan], ['frontend/src/router.tsx', 'backend/config/api.py']);
    const text = report({ lists: [{ file: 'backend/config/api.py', features: ['F01', 'F03', 'F04'] }], open: [{ file: 'other.ts', by: ['F04'] }], plan });
    assert.match(text, /api\.py: F01, F03, F04/);
    assert.doesNotMatch(text, /other\.ts/);
  }],
  ['nothing shared says so', () => assert.match(report({ lists: [], open: [], plan: null }), /No shared file/)],
];

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log(`ok - ${name}`); } catch (e) { failed++; console.log(`not ok - ${name}\n  ${e.message}`); }
}
if (failed) process.exit(1);
