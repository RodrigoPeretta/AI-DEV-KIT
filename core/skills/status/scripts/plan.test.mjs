// Tests for plan.mjs and the panel's page. Run: node core/skills/status/scripts/plan.test.mjs
import assert from 'node:assert';
import { ruleNumbers, countRuleTests, isTestFile, parsePlan, ruleState } from './plan.mjs';
import { renderPanel } from './panel.mjs';

let fail = 0;
const check = (desc, fn) => { try { fn(); console.log(`ok    ${desc}`); } catch (e) { fail++; console.log(`FAIL  ${desc}: ${e.message}`); } };
const PLAN = `# Plan: Shop\n\nApproved: 2026-01-01\n\n## Rules\n**Access**\n- R1. First <b>rule</b>.\nR2. Second.\n- **R3.** Third.\n\n## Deliveries\n| # | Delivery | Rules | Risk | Status |\n|---|---|---|---|---|\n| 1 | Buy | R1-R2 (R3 later) | no | building |\n| 2 | Pay | R2, R3 | yes: money | pending |\n\n## Technical choices\n- x\n`;

check('rule ranges and lists, remarks ignored', () => assert.deepStrictEqual(ruleNumbers('R1-R3, R7 e R9 (R20 only for X)'), [1, 2, 3, 7, 9]));
check('tests that name rules', () => assert.deepStrictEqual(countRuleTests(['void R8_R9_owner() {} test("R10: x") AR1 R10x']), { 8: 1, 9: 1, 10: 1 }));
check('test files', () => {
  for (const f of ['backend/tests/Api/DespesasApiTests.cs', 'src/util/a.test.ts', 'tests/test_a.py', 'pkg/a_test.go']) assert.ok(isTestFile(f), f);
  for (const f of ['src/contest.ts', 'src/latest/a.ts', 'docs/tests/a.md']) assert.ok(!isTestFile(f), f);
});
check('rules, deliveries and states', () => {
  const p = parsePlan(PLAN.replace(/\n/g, '\r\n'), ['R2_works']);
  assert.strictEqual(p.title, 'Shop');
  assert.deepStrictEqual(p.rules.map(r => r.id), ['R1', 'R2', 'R3']);
  const [a, b] = p.deliveries;
  assert.deepStrictEqual(a.rules.map(r => ruleState(a, r)), ['untested', 'tested']);
  assert.deepStrictEqual(b.rules.map(r => ruleState(b, r)), ['todo', 'todo']);
});
check('the page escapes what it shows', () => {
  const t = new Proxy({}, { get: (_, k) => String(k) });
  const html = renderPanel({ stage: 'plan', next: '/build', ...parsePlan(PLAN) }, { title: '<i>', files: [], commits: [], docs: [] }, t);
  assert.ok(!html.includes('<b>rule</b>') && !html.includes('<h1><i>') && html.includes('Second.'));
});
console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
