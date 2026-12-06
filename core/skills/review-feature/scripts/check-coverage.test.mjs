// Tests for check-coverage.mjs. Run: node core/skills/review-feature/scripts/check-coverage.test.mjs
import assert from 'node:assert';
import { changedLines, coverage } from './check-coverage.mjs';

let fail = 0;
const check = (desc, fn) => {
  try { fn(); console.log(`ok    ${desc}`); }
  catch (e) { fail++; console.log(`FAIL  ${desc}: ${e.message}`); }
};

const diff = [
  'diff --git a/src/a.ts b/src/a.ts', 'index 1..2 100644', '--- a/src/a.ts', '+++ b/src/a.ts',
  '@@ -1,2 +1,3 @@', ' const unchanged = true;', '-const removed = oldValue();', '+const added = newValue();', '+}',
  'diff --git a/src/gone.ts b/src/gone.ts', 'deleted file mode 100644', '--- a/src/gone.ts', '+++ /dev/null',
  '@@ -1 +0,0 @@', '-export const gone = 1;',
  'diff --git a/q.sql b/q.sql', '--- a/q.sql', '+++ b/q.sql', '@@ -1 +1 @@', '--- a comment removed', '+++ a comment added',
  'diff --git a/docs/x.md b/docs/x.md', '--- a/docs/x.md', '+++ b/docs/x.md', '@@ -1 +1 @@', '+a document line here',
  'diff --git a/package-lock.json b/package-lock.json', '--- a/package-lock.json', '+++ b/package-lock.json', '@@ -1 +1 @@', '+"lockfileVersion": 3',
  'diff --git a/src/old.ts b/src/new.ts', 'similarity index 100%', 'rename from src/old.ts', 'rename to src/new.ts', '',
].join('\n');
const files = changedLines(diff);
const all = [
  { file: 'src/a.ts', quote: 'const added = newValue();' },
  { file: 'src/gone.ts', quote: 'export const gone = 1;' },
  { file: 'q.sql', quote: 'a comment added' },
];

check('reviewable files: no docs, lockfiles or pure renames; deletions stay', () => {
  assert.deepStrictEqual([...files.keys()].sort(), ['q.sql', 'src/a.ts', 'src/gone.ts']);
});
check('changed lines that look like file headers stay in their file', () => {
  assert.strictEqual(files.get('q.sql').size, 2);
});
check('all files quoted: complete', () => {
  const r = coverage(files, [{ reviewed: [...all.slice(0, 2), { file: 'q.sql', quote: '++ a comment added' }] }]);
  assert.deepStrictEqual([r.missing, r.wrong], [[], []]);
});
check('no reviewed list: everything is missing', () => {
  assert.strictEqual(coverage(files, [{ findings: [] }]).missing.length, 3);
});
check('quote that is not in the diff', () => {
  assert.deepStrictEqual(coverage(files, [{ reviewed: [{ file: 'src/a.ts', quote: 'const invented = 1;' }] }], ['src/a.ts']).wrong, ['src/a.ts']);
});
check('an unchanged context line proves nothing', () => {
  assert.deepStrictEqual(coverage(files, [{ reviewed: [{ file: 'src/a.ts', quote: 'const unchanged = true;' }] }], ['src/a.ts']).wrong, ['src/a.ts']);
});
check('a brace alone proves nothing', () => {
  assert.deepStrictEqual(coverage(files, [{ reviewed: [{ file: 'src/a.ts', quote: '}' }] }], ['src/a.ts']).wrong, ['src/a.ts']);
});
check('diff marker, spacing and Windows path are tolerated', () => {
  const r = coverage(files, [{ reviewed: [{ file: '.\\src\\a.ts', quote: '+  const added  = newValue();' }] }], ['src/a.ts']);
  assert.deepStrictEqual([r.missing, r.wrong], [[], []]);
});
check('two reviewers split the diff', () => {
  const r = coverage(files, [{ reviewed: [all[0]] }, { reviewed: [all[1]] }], ['src/a.ts', 'src/gone.ts']);
  assert.deepStrictEqual([r.missing, r.wrong], [[], []]);
});
check('CRLF diff', () => {
  assert.ok(changedLines(diff.replace(/\n/g, '\r\n')).get('src/a.ts').has('const added = newValue();'));
});

console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
