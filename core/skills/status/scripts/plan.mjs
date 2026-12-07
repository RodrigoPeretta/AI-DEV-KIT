// ai-dev-kit — reads docs/plan.md (short path): rules, deliveries and which tests name each rule.

/** "R1-R3, R7 (only for X)" -> [1, 2, 3, 7]. Text in parentheses is a remark, not a list. */
export function ruleNumbers(text) {
  const out = new Set();
  for (const m of text.replace(/\([^)]*\)/g, ' ').matchAll(/R(\d+)(?:\s*(?:-|–|to|a|até)\s*R(\d+))?/g)) {
    const from = Number(m[1]), to = Math.min(Number(m[2] ?? m[1]), from + 500);
    for (let i = from; i <= to; i++) out.add(i);
  }
  return [...out].sort((a, b) => a - b);
}

/** How many times each rule is named in a test file: R10_accepts..., test('R10: ...'). */
export function countRuleTests(texts) {
  const counts = {};
  for (const t of texts) for (const m of t.matchAll(/(?<![A-Za-z0-9])R(\d+)(?![A-Za-z0-9])/g)) counts[m[1]] = (counts[m[1]] || 0) + 1;
  return counts;
}

export const isTestFile = f => /(^|[\/_.-])(tests?|specs?|__tests__|e2e)([\/_.-]|$)|tests?\.cs$|test\.(java|kt)$/i.test(f)
  && /\.(cs|[cm]?[jt]sx?|py|java|kt|go|rb|php|rs|dart|swift)$/i.test(f);

export function parsePlan(text, testTexts = []) {
  const plan = text.replace(/\r\n/g, '\n');
  const section = name => plan.split(new RegExp(`^## ${name}[ \\t]*$`, 'm'))[1]?.split(/^## /m)[0] || '';
  const counts = countRuleTests(testTexts);
  const rules = {};
  for (const m of section('Rules').matchAll(/^\s*(?:[-*]\s+)?(?:\*\*)?R(\d+)\.(?:\*\*)?\s+(.+)$/gm)) {
    rules[m[1]] = { id: `R${m[1]}`, text: m[2].replace(/\*\*/g, '').trim(), tests: counts[m[1]] || 0 };
  }
  const deliveries = section('Deliveries').split('\n')
    .filter(l => /^\|\s*\d+\s*\|/.test(l))
    .map(l => l.split('|').slice(1, -1).map(c => c.trim()))
    .map(c => ({ id: c[0], name: c[1], status: c[c.length - 1].toLowerCase(), rules: ruleNumbers(c[2] || '').map(n => rules[n]).filter(Boolean) }));
  return {
    title: (/^# (?:Plan:\s*)?(.+)$/m.exec(plan)?.[1] || '').trim(),
    approved: /^Approved:[ \t]*[^\s<]/m.test(plan),
    rules: Object.values(rules),
    deliveries,
  };
}

/** A rule's state inside a delivery. A pending delivery is "todo" even if an older test names the rule. */
export function ruleState(delivery, rule) {
  if (delivery.status === 'done') return 'approved';
  if (delivery.status === 'pending') return 'todo';
  return rule.tests ? 'tested' : 'untested';
}
