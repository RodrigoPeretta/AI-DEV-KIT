// Run: node core/skills/spec-writer/scripts/contract-check.test.mjs
import assert from 'node:assert';
import { checkContract, MAX_ITEMS } from './contract-check.mjs';

const ids = n => Array.from({ length: n }, (_, i) => `UI-A-${String(i + 1).padStart(2, '0')}`);
const contract = ({ items = ids(2), rows = [`| a | PRD | ${items.join(', ')} |`], top = '' } = {}) =>
  `# Contract: X\n${top}\n## Coverage\n| Requirement | Source | Items |\n|---|---|---|\n${rows.join('\n')}\n\n## UI\n${items.map(i => `#### \`${i}\`: label\n- given: x\n`).join('\n')}`;
const problems = o => checkContract(contract(o)).problems.join('\n');

const tests = [
  ['a complete contract passes', () => assert.deepStrictEqual(checkContract(contract()), { count: 2, surfaces: { UI: 2 }, reason: null, problems: [] })],
  ['Windows line endings', () => assert.deepStrictEqual(checkContract(contract().replace(/\n/g, '\r\n')).problems, [])],
  ['repeated ID', () => assert.match(problems({ items: ['UI-A-01', 'UI-A-01'] }), /repeated item IDs: UI-A-01/)],
  ['cited and not written', () => assert.match(problems({ rows: ['| a | PRD | UI-A-01, UI-A-02, API-B-01 |'] }), /not written: API-B-01/)],
  ['written and not asked for', () => assert.match(problems({ rows: ['| a | PRD | UI-A-01 |'] }), /no requirement asks for: UI-A-02/)],
  ['requirement without item or reason', () => assert.match(problems({ rows: ['| a | PRD | UI-A-01, UI-A-02 |', '| lost | S3 | — |'] }), /no reason: lost/)],
  ['a reason is enough', () => assert.strictEqual(problems({ rows: ['| a | PRD | UI-A-01, UI-A-02 |', '| b | S3 | — (reason: F04) |'] }), '')],
  ['no coverage section', () => assert.match(checkContract('#### `UI-A-01`: x').problems.join(), /no "## Coverage"/)],
  ['exactly the limit', () => assert.strictEqual(problems({ items: ids(MAX_ITEMS) }), '')],
  ['one over the limit', () => assert.match(problems({ items: ids(MAX_ITEMS + 1) }), new RegExp(`${MAX_ITEMS + 1} items, more than ${MAX_ITEMS}`))],
  ['over the limit with a reason', () => assert.strictEqual(problems({ items: ids(MAX_ITEMS + 1), top: 'Size: 41 items (one import with many input formats)\n' }), '')],
  ['an empty reason does not count', () => assert.match(problems({ items: ids(MAX_ITEMS + 1), top: 'Size: 41 items ()\n' }), /more than \d+/)],
];
let fail = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log(`ok    ${name}`); } catch (e) { fail++; console.log(`FAIL  ${name}: ${e.message}`); }
}
process.exit(fail ? 1 : 0);
