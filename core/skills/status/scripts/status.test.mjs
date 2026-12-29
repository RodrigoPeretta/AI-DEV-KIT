// Tests for status.mjs. Run: node core/skills/status/scripts/status.test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { overview, byWave, bar, stageIndex, stageCell, estimate, WORDS } from './views.mjs';
import { computeStatus, checkStack, render, stageOf, detail, pick, prdSizes, journalSteps, TEXT } from './status.mjs';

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
check('detail: who, stage, frees and the journal steps', () => {
  const s = computeStatus({ progress: wave2(), claims: [{ ...claimed('F04', 'bia'), stage: 'implementing', branch: 'f04-r' }], me: 'ana' });
  const t = detail(s, 'f04', { branch: 'f04-r', journal }, TEXT.pt);
  assert.match(t, /## F04 x/);
  assert.match(t, /\| Quem \| bia \|/);
  assert.match(t, /\| Etapa \| 🟩🟩⬜⬜⬜⬜ testes \|/);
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
check('views: bars', () => {
  assert.strictEqual(bar(3, 2, 20), '🟩🟩🟨⬜⬜⬜⬜⬜⬜⬜');
  assert.strictEqual(bar(0, 1, 30), '🟨⬜⬜⬜⬜⬜⬜⬜⬜⬜', 'something started always shows');
  assert.strictEqual(bar(1, 0, 1), '🟩'.repeat(10));
});
check('views: stage from the status and the journal', () => {
  assert.strictEqual(stageIndex({ stage: 'writing spec' }), 1);
  assert.strictEqual(stageIndex({ stage: 'implementing', now: 'Step 2: tester running' }), 2);
  assert.strictEqual(stageIndex({ stage: 'implementing', now: 'Etapa 3b: sincronia' }), 4);
  assert.strictEqual(stageIndex({ stage: 'implementing', now: 'Step 5, fix cycle 2' }), 5);
  assert.strictEqual(stageIndex({ stage: 'verified' }), 6);
  assert.strictEqual(stageCell(WORDS.pt, { stage: 'spec ready', status: 'pending' }), '🟩⬜⬜⬜⬜⬜ spec pronta');
  assert.strictEqual(stageCell(WORDS.pt, { stage: 'in progress', status: 'pending' }), 'em andamento', 'unknown stage: no bar');
});
const DAY = 86400000, NOW = Date.parse('2026-12-23T18:00:00Z');
const board = () => {
  const p = progress({ F00: f('done', [], 0, 'Base'), F00b: f('pending', ['F00'], 1, 'Cloud'), F01: f('done', ['F00'], 1, 'Login'),
    F03: f('pending', ['F01'], 2, 'People'), F04: f('implementing', ['F01'], 2, 'Network'), F07: f('pending', ['F01'], 2, 'Items'),
    F05: f('pending', ['F03', 'F04'], 3, 'Classes'), F08: f('pending', ['F05', 'F07'], 4, 'Tests') });
  const s = computeStatus({ progress: p, claims: [{ ...claimed('F03', 'ana'), name: 'Ana', stage: 'writing spec', createdAt: '2026-12-23T15:00:00Z' }], me: 'ana' });
  const F = id => s.features.find(r => r.id === id);
  Object.assign(F('F00'), { doneBy: 'Ana', doneAt: '2026-12-22T10:00:00Z' });
  Object.assign(F('F01'), { doneBy: 'Bia', doneAt: '2026-12-23T10:00:00Z' });
  F('F03').stage = 'writing spec';
  Object.assign(F('F04'), { now: 'Step 5, fix cycle 3', cycle: 3, lastTs: NOW - 3 * DAY });
  s.title = 'School';
  return s;
};
check('overview: progress, waves, in progress, attention, recent, next', () => {
  const t = overview(board(), WORDS.pt, NOW);
  assert.match(t, /^### School/);
  assert.match(t, /\*\*Progresso\*\* 🟩🟩🟩🟨🟨⬜⬜⬜⬜⬜ \*\*2 de 8 \(25%\)\*\*/);
  assert.match(t, /\| 1 \| .* \| 1 de 2 · F00b ficou para trás \|/);
  assert.match(t, /\| 3 a 4 \| ⬜⬜⬜⬜⬜⬜⬜⬜⬜⬜ \| 0 de 2 · esperando \|/);
  assert.match(t, /\| 📝 \| F03 \| People \| Ana \| 🟩⬜⬜⬜⬜⬜ spec \| 3h \|/);
  assert.match(t, /\| 🔨 \| F04 \| Network \| - \| 🟩🟩🟩🟩🟩⬜ correção \| - \|/);
  assert.match(t, /🕒 \*\*Cloud \(F00b\)\*\* ficou para trás: é da onda 1, está pronta desde 22\/12 e ninguém pegou\./);
  assert.match(t, /🛑 \*\*Network \(F04\)\*\* está sem push há 3 dias/);
  assert.match(t, /🔁 \*\*Network \(F04\)\*\* está no 3º ciclo de correção/);
  assert.match(t, /\| F01 \| Login \| Bia \| 23\/12 \|\n\| F00 \| Base \| Ana \| 22\/12 \|/, 'most recent first');
  assert.match(t, /Próximas:\*\* Items$/m);
});
check('overview: nothing to say is said plainly', () => {
  const s = computeStatus({ progress: progress({ F00: f('pending', [], 0, 'Base') }) });
  const t = overview(s, WORDS.en, NOW);
  assert.match(t, /Nothing in progress\./);
  assert.match(t, /Nothing needs attention\./);
  assert.match(t, /Nothing done yet\./);
});
check('all: one table per wave, waiting waves together', () => {
  const t = byWave(board(), WORDS.pt);
  assert.match(t, /\*\*Onda 1\*\* · 1 de 2\n\n\| \| ID \| Funcionalidade \| Quem \| Etapa \| Depende de \| Libera \|/);
  assert.match(t, /\| ✅ \| F01 \| Login \| Bia \| 🟩🟩🟩🟩🟩🟩 concluída \| F00 \| F03, F04, F07 \|\n\| 🕒 \| F00b \| Cloud \| - \| ficou para trás \|/);
  assert.match(t, /\| 🟢 \| F07 \| Items \| - \| pode começar \|/);
  assert.match(t, /\*\*Ondas 3 a 4\*\* · esperando[\s\S]*\| ⏳ \| F08 \| Tests \| 4 \| F05, F07 \|/);
});
check('size: the criteria of each feature in the PRD, all its sections', () => {
  const prd = '# PRD\n\n## Features\n### F01. Login\n- a\n- b\n\n### F02. Menu\n- c\n\n## Criteria\n### F01. Login\n- d\n  - nested\n### F03. Items\nno list\n';
  assert.deepStrictEqual(prdSizes(prd), { F01: 4, F02: 1, F03: 0 });
});
check('estimate: pace from what was done, range from the fastest and slowest', () => {
  const H = 3600000;
  const s = computeStatus({ progress: progress({ F01: f('done', [], 1), F02: f('done', [], 1), F03: f('pending', ['F01'], 2), F04: f('pending', ['F01'], 2) }) });
  const F = id => s.features.find(r => r.id === id);
  Object.assign(F('F01'), { size: 10, buildMs: 2 * H }); Object.assign(F('F02'), { size: 10, buildMs: 4 * H });
  Object.assign(F('F03'), { size: 20 }); Object.assign(F('F04'), { size: 10 });
  s.people = 2;
  const e = estimate(s);
  assert.deepStrictEqual([e.measured, e.left, e.leftSize, e.ms / H, e.lowMs / H, e.highMs / H, e.confidence], [2, 2, 30, 9, 6, 12, 0]);
  const t = overview(s, WORDS.pt, NOW);
  assert.match(t, /\| Ritmo \| 2 funcionalidades em 6h de construção · ~3h cada \|/);
  assert.match(t, /\| Estimativa \| \*\*~9h de construção\*\* · com 2 pessoas em paralelo, ~4,5h cada \|/);
  assert.match(t, /\| Faixa \| de 6h a 12h · confiança baixa: 2 medidas \|/);
});
check('estimate: nothing measured yet → no section', () => {
  const s = computeStatus({ progress: progress({ F01: f('pending', [], 1) }) });
  assert.strictEqual(estimate(s), null);
  assert.doesNotMatch(overview(s, WORDS.en, NOW), /Pace/);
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

check('pull requests: verified asks for /deliver, a merged one for /close-feature', () => {
  const verified = () => ({ ...f('verified', [], 1, 'Item bank'), slug: 'item-bank' });
  assert.strictEqual(computeStatus({ progress: progress({ F07: verified() }) }).features[0].next, 'human check, then /close-feature F07');
  assert.strictEqual(computeStatus({ progress: progress({ F07: verified() }), remotePr: true, merged: {} }).features[0].next, 'human check, then /deliver F07');
  const s = computeStatus({ progress: progress({ F07: verified() }), remotePr: true, merged: { 'f07-item-bank': 14, 'f03-people': 12 } });
  assert.deepStrictEqual([s.features[0].next, s.features[0].mergedPr], ['/close-feature F07', 14]);
  assert.match(overview(s, WORDS.pt, NOW), /🔀 \*\*Item bank \(F07\)\*\*: o PR #14 foi mesclado; falta `\/close-feature F07`/);
  const claimed = computeStatus({ progress: progress({ F07: verified() }), remotePr: true, merged: { 'f07-other-name': 9 },
    claims: [{ feature: 'F07', login: 'ana', branch: 'f07-other-name' }], me: 'ana' });
  assert.strictEqual(claimed.features[0].mergedPr, 9);
  const done = computeStatus({ progress: progress({ F07: { ...verified(), status: 'done' } }), remotePr: true, merged: { 'f07-item-bank': 14 } });
  assert.doesNotMatch(overview(done, WORDS.en, NOW), /🔀/);
});

check('a started feature whose dependency is not done waits, it is not resumed', () => {
  // Planning found that F14 needs code F09 creates: F09 went into depends_on.
  const p = progress({ F01: f('done', [], 1), F09: f('pending', ['F01'], 2), F14: { ...f('pending', ['F01', 'F09'], 2), branch: 'f14-x' } });
  const s = computeStatus({ progress: p, claims: [{ ...claimed('F14', 'ana'), stage: 'implementing' }, claimed('F09', 'bia')], me: 'ana' });
  const r = s.features.find(x => x.id === 'F14');
  assert.strictEqual(r.next, 'waits for F09');
  assert.strictEqual(s.next, 'waits for F09');
  assert.match(pick(s, TEXT.pt), /\| ⏳ \| F14 \|[^\n]*espera F09/);
  assert.match(render(s, { T: TEXT.pt }), /\| ⏳ \| F14 \|/);
  assert.match(overview(s, WORDS.pt, '2026-12-29T00:00:00Z'), /\| ⏳ \| F14 \|[^\n]*falta F09/);
  const implementing = computeStatus({ progress: progress({ F09: f('pending'), F14: f('implementing', ['F09']) }) });
  assert.strictEqual(implementing.next, 'waits for F09');
});
check('a dependency built against a stub does not block', () => {
  const s = computeStatus({ progress: progress({ F09: f('pending'), F14: { ...f('pending', ['F09']), stubs: ['F09'] } }) });
  assert.strictEqual(s.features.find(x => x.id === 'F14').next, '/feature F14');
});

console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
