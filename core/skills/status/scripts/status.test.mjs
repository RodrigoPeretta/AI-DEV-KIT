// Tests for status.mjs. Run: node core/skills/status/scripts/status.test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { computeStatus, checkStack, render, stageOf, summary, detail, pick, journalSteps, TEXT } from './status.mjs';

let fail = 0;
const check = (desc, fn) => {
  try { fn(); console.log(`ok    ${desc}`); }
  catch (e) { fail++; console.log(`FAIL  ${desc}: ${e.message}`); }
};

const progress = (features) => ({ integration_branch: 'develop', features });
const f = (status, depends_on = [], wave = 1, name = 'x') => ({ status, depends_on, wave, name });

check('no progress file: start-project', () => {
  assert.strictEqual(computeStatus({ progress: null }).next, '/start-project');
});
const plan = (approved, ...st) => `# Plan: x\n\nApproved: ${approved}\n\n## Deliveries\n| # | Delivery | Rules | Risk | Status |\n|---|---|---|---|---|\n${st.map((s, i) => `| ${i + 1} | d | R1 | no | ${s} |`).join('\n')}\n\n## Technical choices\n- x\n`;
check('plan waiting for approval', () => {
  assert.match(computeStatus({ progress: null, plan: plan('', 'pending') }).next, /approval/);
});
check('plan: next delivery', () => {
  const s = computeStatus({ progress: null, plan: plan('2026-01-01', 'done', 'pending') });
  assert.strictEqual(s.next, '/build (delivery 2)');
});
check('plan: delivery waiting for the user', () => {
  assert.match(computeStatus({ progress: null, plan: plan('2026-01-01', 'check', 'pending') }).next, /try delivery 1/);
});
check('plan: CRLF and all done', () => {
  assert.match(computeStatus({ progress: null, plan: plan('2026-01-01', 'done').replace(/\n/g, '\r\n') }).next, /all deliveries done/);
});
check('the full path wins over a plan', () => {
  assert.strictEqual(computeStatus({ progress: progress({ F00: f('pending', [], 0) }), plan: plan('x', 'pending') }).next, '/feature F00');
});
check('F00 ready first', () => {
  const s = computeStatus({ progress: progress({ F00: f('pending', [], 0), F01: f('pending', ['F00']) }) });
  assert.strictEqual(s.next, '/feature F00');
  assert.strictEqual(s.features.find(r => r.id === 'F01').next, 'waits for F00');
});
check('in-flight feature wins over ready ones', () => {
  const s = computeStatus({ progress: progress({ F00: f('done', [], 0), F01: f('implementing', ['F00']), F02: f('pending', ['F00']) }) });
  assert.strictEqual(s.next, '/feature F01 (resume)');
});
check('verified asks for the human check', () => {
  const s = computeStatus({ progress: progress({ F00: f('verified', [], 0) }) });
  assert.strictEqual(s.next, 'human check, then /close-feature F00');
});
check('outline feature is not ready', () => {
  const prd = '### F02. Reports (outline)\n';
  const s = computeStatus({ progress: progress({ F00: f('done', [], 0), F02: f('pending', ['F00']) }), prd });
  assert.strictEqual(s.features.find(r => r.id === 'F02').ready, false);
});
check('open question blocks the feature it affects', () => {
  const prd = '| Q1 | Push or email? | F03 | wave 2 | open |\n';
  const s = computeStatus({ progress: progress({ F00: f('done', [], 0), F03: f('pending', ['F00']) }), prd });
  assert.match(s.features.find(r => r.id === 'F03').next, /Q1/);
  assert.strictEqual(s.openQuestions.length, 1);
});
check('all done and develop ahead of main: release', () => {
  const s = computeStatus({ progress: progress({ F00: f('done', [], 0), F01: f('done', ['F00']) }), aheadOfMain: true });
  assert.strictEqual(s.next, '/release');
});
check('sorted by wave then id', () => {
  const s = computeStatus({ progress: progress({ F10: f('pending', [], 1), F02: f('pending', [], 1), F00: f('pending', [], 0) }) });
  assert.deepStrictEqual(s.features.map(r => r.id), ['F00', 'F02', 'F10']);
});

const claimed = (feature, login) => ({ feature, login, since: '2026-12-23', number: 9, url: 'https://gh/9' });
const wave2 = () => progress({ F01: f('done', [], 1), F03: f('pending', ['F01'], 2), F04: f('pending', ['F01'], 2), F05: f('pending', ['F01'], 2) });
check('team: a feature claimed by someone else is not ready, and says by whom', () => {
  const s = computeStatus({ progress: wave2(), claims: [claimed('F03', 'ana'), claimed('F04', 'bia')], me: 'ana' });
  const F = id => s.features.find(r => r.id === id);
  assert.deepStrictEqual([F('F04').ready, F('F04').next, F('F04').who], [false, 'in progress by bia', 'bia']);
  assert.deepStrictEqual([F('F03').ready, F('F03').who], [true, 'ana']);
  assert.strictEqual(s.next, '/feature F03 (resume)', 'my own claimed feature comes first');
});
check('team: next skips what others claimed', () => {
  const s = computeStatus({ progress: wave2(), claims: [claimed('F03', 'bia')], me: 'ana' });
  assert.strictEqual(s.next, '/feature F04');
});
check('team: the table gets a Who column; the roadmap does not', () => {
  const s = computeStatus({ progress: wave2(), claims: [claimed('F04', 'bia')], me: 'ana' });
  const t = render(s);
  assert.match(t, /\| Who \|/);
  assert.match(t, /\| F04 \|.*\| in progress \|.*\| bia \| in progress by bia \|/);
  assert.doesNotMatch(render(s, { who: false }), /Who/);
});
check('team: their stage from their branch', () => {
  const prog = st => JSON.stringify({ features: { F04: { status: st } } });
  assert.strictEqual(stageOf('F04', prog('pending'), ['docs/PRD.md']), 'writing spec');
  assert.strictEqual(stageOf('F04', prog('pending'), ['docs/F04-rede/spec.md', 'docs/F04-rede/contract.md']), 'spec ready');
  assert.strictEqual(stageOf('F04', prog('implementing'), ['docs/F04-rede/spec.md']), 'implementing');
  assert.strictEqual(stageOf('F04', null, []), 'writing spec');
  assert.strictEqual(stageOf('F04', prog('pending'), ['docs/F040-x/spec.md']), 'writing spec');
});
check('team: the table shows their stage, or in progress when not pushed', () => {
  const s = computeStatus({ progress: wave2(), claims: [{ ...claimed('F04', 'bia'), stage: 'implementing' }, claimed('F05', 'bia')], me: 'ana' });
  const t = render(s);
  assert.match(t, /\| 🔨 \| F04 \|.*\| implementing \|.*\| bia \|/);
  assert.match(t, /\| F05 \|.*\| in progress \|.*\| bia \|/);
});
check('stage: a journal means the build started', () => {
  assert.strictEqual(stageOf('F04', JSON.stringify({ features: { F04: { status: 'pending' } } }), ['docs/F04-r/spec.md', 'docs/F04-r/orchestration-2026.md']), 'implementing');
});
const journal = '# Orchestration\n\n| | |\n|---|---|\n| **Agora** | Etapa 2: tester rodando |\n\n## Etapas\n| Etapa | Resultado |\n|---|---|\n| 1 Preparação | ok |\n\n## Log\n- x\n';
check('journal: steps table and nothing after it', () => {
  assert.deepStrictEqual(journalSteps(journal), ['| Etapa | Resultado |', '|---|---|', '| 1 Preparação | ok |']);
  assert.deepStrictEqual(journalSteps('# no steps'), []);
  assert.strictEqual(journalSteps(journal.replace('## Etapas', '## Steps').replace(/\n/g, '\r\n')).length, 3);
});
check('summary: overview by wave, in progress with stage, what can start', () => {
  const s = computeStatus({ progress: wave2(), claims: [{ ...claimed('F04', 'bia'), stage: 'spec ready' }, claimed('F03', 'ana')], me: 'ana' });
  s.features.find(r => r.id === 'F03').stage = 'writing spec';
  const t = summary(s, TEXT.pt);
  assert.match(t, /\| \*\*Total\*\* \| \*\*4\*\* \| \*\*1 \(25%\)\*\* \| \*\*2\*\* \| \*\*1\*\* \|/);
  assert.match(t, /\| F04 x \| bia \| spec pronta \| 2026-12-23 \|/);
  assert.match(t, /\| F03 x \| ana \(você\) \| escrevendo a spec \|/);
  assert.match(t, /## Podem começar[\s\S]*\| F05 x \| 2 \| - \|/);
  assert.match(t, /Próximo passo: \/feature F03 \(retomar\)/);
});
check('summary: team off has no Who column', () => {
  const s = computeStatus({ progress: progress({ F01: f('implementing', [], 1) }) });
  assert.match(summary(s), /\| Feature \| Stage \|\n\|---\|---\|\n\| F01 x \| implementing \|/);
});
check('detail: who, stage, frees and the journal steps', () => {
  const s = computeStatus({ progress: wave2(), claims: [{ ...claimed('F04', 'bia'), stage: 'implementing', branch: 'f04-r' }], me: 'ana' });
  const t = detail(s, 'f04', { branch: 'f04-r', journal }, TEXT.pt);
  assert.match(t, /## F04 x/);
  assert.match(t, /\| Quem \| bia \|/);
  assert.match(t, /\| Etapa \| implementando \|/);
  assert.match(t, /\| Agora \| Etapa 2: tester rodando \|/);
  assert.match(t, /\| 1 Preparação \| ok \|/);
  assert.match(detail(s, 'F01', {}, TEXT.pt), /\| Libera \| F03, F04, F05 \|[\s\S]*Ainda sem diário/);
  assert.match(detail(s, 'F99', {}, TEXT.pt), /não está/);
});
check('pick: one sentence, then done, in progress, ready, waiting', () => {
  const p = progress({ F01: f('done', [], 1), F03: f('pending', ['F01'], 2), F04: f('pending', ['F01'], 2), F05: f('pending', ['F01'], 2), F06: f('pending', ['F03', 'F04'], 3) });
  const s = computeStatus({ progress: p, claims: [{ ...claimed('F04', 'bia'), stage: 'implementing' }], me: 'ana' });
  const t = pick(s, TEXT.pt);
  assert.match(t, /^1 de 5 features concluídas, 1 em andamento, 2 prontas para começar e 1 esperando outras\./);
  const ids = [...t.matchAll(/^\| \S+ \| (F\d+) \|/gm)].map(m => m[1]);
  assert.deepStrictEqual(ids, ['F01', 'F04', 'F03', 'F05', 'F06']);
  assert.match(t, /\| 🔨 \| F04 \| x \| 2 \| implementando · bia \|/);
  assert.match(t, /\| 🟢 \| F03 \| x \| 2 \| pronta para começar \|/);
  assert.match(t, /\| ⏳ \| F06 \| x \| 3 \| espera F03 e F04 \|/);
  assert.doesNotMatch(t, /Próximo passo/);
});
check('team off: no Who column, same table as before', () => {
  const s = computeStatus({ progress: wave2() });
  assert.doesNotMatch(render(s), /Who/);
  assert.strictEqual(s.features.find(r => r.id === 'F04').ready, true);
});

const project = files => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adk-st-'));
  for (const [p, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), body);
  }
  return dir;
};
const G = 'skills/project-guideline/SKILL.md';
check('stack: no guideline is not ok', () => {
  const s = checkStack(project({}));
  assert.deepStrictEqual([s.ok, s.guideline], [false, false]);
});
check('stack: the guideline is read in place, no installed copy needed', () => {
  assert.strictEqual(checkStack(project({ [`stack/${G}`]: 'a' })).ok, true);
});
const X = 'skills/react/SKILL.md';
check('stack: external skill staged but not installed', () => {
  const s = checkStack(project({ [`stack/${G}`]: 'a', [`stack/${X}`]: 'a' }));
  assert.deepStrictEqual([s.ok, s.missing], [false, ['react']]);
});
check('stack: external skill outdated', () => {
  const s = checkStack(project({ [`stack/${G}`]: 'a', [`stack/${X}`]: 'b', [`.claude/${X}`]: 'a' }));
  assert.deepStrictEqual([s.ok, s.outdated], [false, ['react']]);
});
check('stack: external skill installed, only line endings differ', () => {
  assert.strictEqual(checkStack(project({ [`stack/${G}`]: 'a', [`stack/${X}`]: 'a\r\nb', [`.claude/${X}`]: 'a\nb' })).ok, true);
});
check('stack: permission staged but not installed', () => {
  const s = checkStack(project({ [`stack/${G}`]: 'a', 'stack/permissions.json': '{"allow":["Bash(x)"],"deny":["Bash(y)"]}', '.claude/settings.json': '{"permissions":{"allow":["Bash(x)"]}}' }));
  assert.deepStrictEqual([s.ok, s.permissions], [false, ['Bash(y)']]);
});

console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
