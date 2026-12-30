// Tests for kanban.mjs. Run: node core/skills/kanban/scripts/kanban.test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  columnOf, parseSpec, countPhases, countCriteria, reportResult, stampOf, debtFor, decisionsOf, prdSections, githubBase, renderPage, hrefTo,
  stepRows, allDebt, frontMatter, usageView,
} from './kanban.mjs';
import { encodeDir, transcriptDirs, projectRoots, featureOfBranch, scanUsage, entryOf, mergeUsage, sumPeople, totalOf } from './usage.mjs';

let fail = 0;
const check = (desc, fn) => {
  try { fn(); console.log(`ok    ${desc}`); }
  catch (e) { fail++; console.log(`FAIL  ${desc}: ${e.message}`); }
};

check('columns: done, waiting even when started, spec, build, human check, ready', () => {
  assert.strictEqual(columnOf({ status: 'done' }), 'done');
  assert.strictEqual(columnOf({ status: 'pending', active: true, stage: 'implementing', next: 'waits for F09' }), 'waiting');
  assert.strictEqual(columnOf({ status: 'pending', active: true, stage: 'spec ready', next: '/feature F03 (resume)' }), 'spec');
  assert.strictEqual(columnOf({ status: 'implementing', active: true, stage: 'implementing', next: '' }), 'build');
  assert.strictEqual(columnOf({ status: 'pending', active: true, stage: 'verified', next: 'in progress by bia' }), 'check');
  assert.strictEqual(columnOf({ status: 'pending', ready: true, next: '/feature F10' }), 'ready');
  assert.strictEqual(columnOf({ status: 'pending', next: 'waits for F00b' }), 'waiting');
});

check('spec: overview, rules in both formats, S items', () => {
  const spec = '# Spec: x\n\n## 1. Overview\n\nThe school records a photo.\n\nSecond paragraph.\n\n## 3. Requirements\n- **R39.** Only who can enrol.\n- **R109** Who asks.\n- **S1** `GET /x`\n- **S2.** list\n';
  const s = parseSpec(spec);
  assert.deepStrictEqual(s.rules.map(r => r.id), ['R39', 'R109']);
  assert.strictEqual(s.rules[0].text, 'Only who can enrol.');
  assert.strictEqual(s.sItems, 2);
  assert.match(s.overview, /^The school records a photo\.\n\nSecond paragraph\.$/);
});

check('plan phases and contract criteria are counted once each', () => {
  assert.strictEqual(countPhases('## Phase 1: data\n### Phase 2\n**Fase 3** x\n## Phase 1 again'), 3);
  assert.strictEqual(countCriteria('### API-HOST-03 x\n- **UI-LOOK-01** y\n| WRK-02 | z |\n### API-HOST-03 dup\nnot API-X-09 here'), 3);
});

check('report results: evaluation status, review verdict, human check approval', () => {
  assert.deepStrictEqual(reportResult('**Run:** x   **Scope:** full   **Status:** clean\n'), { result: 'clean', scope: 'full' });
  assert.strictEqual(reportResult('**Execução:** x   **Escopo:** fix-diff\n**Veredito:** clean').result, 'clean');
  assert.strictEqual(reportResult('# Checagem\n\n**Aprovado por Ana em 2026-12-30.**\n').result, 'Aprovado por Ana em 2026-12-30.');
  assert.strictEqual(stampOf('eval-report-2026-12-30T14-45-01Z.md'), '2026-12-30T14:45:01Z');
});

check('debt: what the feature left and what is scheduled for it', () => {
  const t = '| Data | Origem | Item | Por que foi aceito | Quando pagar | Status |\n|---|---|---|---|---|---|\n' +
    '| 2026-12-23 | F01/R-SEC-02 | logs sem limite | prazo | Antes da F00b | scheduled (F00b) |\n' +
    '| 2026-12-23 | F01b/R-1 | menu | x | F14 | scheduled (F14) |\n| 2026-12-23 | F14/R-2 | foto | y | - | accepted |\n';
  const d = debtFor('F14', t);
  assert.deepStrictEqual(d.from.map(r => r.origin), ['F14/R-2']);
  assert.deepStrictEqual(d.scheduled.map(r => r.origin), ['F01b/R-1']);
  assert.strictEqual(debtFor('F00b', t).scheduled.length, 1);
  assert.strictEqual(debtFor('F00', t).scheduled.length, 0);
});

check('decisions: only files that list the feature, with their TDs', () => {
  const t = '---\nfeatures: [F05b, F08]\nstatus: decided\n---\n\n# x\n\n## TD-01: User name format\n\n## TD-02: Sheet\n';
  assert.deepStrictEqual(decisionsOf('F05b', t), { status: 'decided', tds: [{ id: 'TD-01', title: 'User name format' }, { id: 'TD-02', title: 'Sheet' }] });
  assert.strictEqual(decisionsOf('F05', t), null);
});

check('PRD: every section of the feature, not the next one', () => {
  const prd = '## Features\n### F14. Face roll call\nstory\n### F15. Privacy\nother\n## Criteria\n### F14. Face roll call\n- c1\n';
  const s = prdSections('F14', prd);
  assert.match(s, /story/); assert.match(s, /- c1/); assert.doesNotMatch(s, /other/);
});

check('GitHub base from ssh and https remotes; none elsewhere', () => {
  assert.strictEqual(githubBase('git@github.com:acme/school-app.git'), 'https://github.com/acme/school-app');
  assert.strictEqual(githubBase('https://github.com/acme/school-app'), 'https://github.com/acme/school-app');
  assert.strictEqual(githubBase('https://gitlab.com/acme/x.git'), null);
});

check('local links: relative on the same drive, file URL otherwise', () => {
  const base = path.join(os.tmpdir(), 'kb');
  assert.strictEqual(hrefTo(path.join(base, 'docs'), path.join(base, 'docs', 'F01-x', 'a b.png')), 'F01-x/a%20b.png');
});

check('page: data cannot close the script tag, and the template is filled', () => {
  const tpl = fs.readFileSync(new URL('./board.html', import.meta.url), 'utf8');
  const html = renderPage({ lang: 'pt', title: 'Rede <Escolar>', features: [{ name: '</script><img src=x onerror=alert(1)>' }] }, tpl);
  assert.doesNotMatch(html, /<\/script><img/);
  assert.match(html, /<html lang="pt">/);
  assert.match(html, /<title>Kanban · Rede &lt;Escolar&gt;<\/title>/);
  const json = /<script type="application\/json" id="data">([\s\S]*?)<\/script>/.exec(html)[1];
  assert.strictEqual(JSON.parse(json).features[0].name, '</script><img src=x onerror=alert(1)>');
  assert.doesNotMatch(html, /__DATA__|__LANG__|__TITLE__/);
});

check('journal steps table, after the status panel', () => {
  const j = '| | |\n|---|---|\n| **Agora** | x |\n\n## Etapas\n\n| Etapa | Papel / agente | Resultado | Tempo | Tokens |\n|---|---|---|---|---|\n| 2 Testes | tester | 61 vermelhos | 9m | 106k |\n| 3 Implementação | developer | ok | 1h | 245k |\n\n## Registro';
  const s = stepRows(j);
  assert.strictEqual(s.length, 2);
  assert.deepStrictEqual(s[0], { step: '2 Testes', role: 'tester', result: '61 vermelhos', time: '9m', tokens: '106k' });
  assert.deepStrictEqual(stepRows('no table'), []);
});

check('all debt rows, with the feature of the origin', () => {
  const d = allDebt('| Data | Origem | Item | Por que foi aceito | Quando pagar | Status |\n|---|---|---|---|---|---|\n| 2026-01-02 | F03/R-SEC-01 | Sem limite | prazo | F09 | scheduled (F09) |\n| 2026-01-01 | architecture/TD-09 | Backups | ok | antes | accepted |');
  assert.strictEqual(d.length, 2);
  assert.strictEqual(d[0].feature, 'F03');
  assert.strictEqual(d[0].why, 'prazo');
  assert.strictEqual(d[1].feature, null);
});

check('front matter and heading', () => {
  const fm = frontMatter('---\nid: ADR-0004\ntitle: Cache por sessão\nstatus: Accepted\nfeatures: [F01, "F05"]\n---\n\n# Contexto\n');
  assert.strictEqual(fm.title, 'Cache por sessão');
  assert.deepStrictEqual(fm.featureList, ['F01', 'F05']);
  assert.strictEqual(fm.heading, 'Contexto');
  assert.deepStrictEqual(frontMatter('# Só título').featureList, []);
  assert.strictEqual(frontMatter('# Só título').heading, 'Só título');
});

check('branch to feature: longest ID wins, exact branches first', () => {
  const ids = ['F05', 'F05b', 'F14'];
  assert.strictEqual(featureOfBranch('f05b-importacao', ids), 'F05b');
  assert.strictEqual(featureOfBranch('f05-cadastro', ids), 'F05');
  assert.strictEqual(featureOfBranch('feature/f14-relatorios', ids), 'F14');
  assert.strictEqual(featureOfBranch('develop', ids), null);
  assert.strictEqual(featureOfBranch('outra-coisa', ids, { 'outra-coisa': 'F14' }), 'F14');
  assert.strictEqual(featureOfBranch('f050-x', ids), null);
});

check('transcripts: per feature and role, one count per message, active time', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kanban-usage-'));
  const root = path.join(home, 'work', 'meu-projeto');
  const dir = path.join(home, 'projects', encodeDir(root));
  const wt = path.join(home, 'projects', encodeDir(root) + '-f02');
  const other = path.join(home, 'projects', 'outro-projeto');
  fs.mkdirSync(path.join(dir, 's1', 'subagents'), { recursive: true });
  fs.mkdirSync(wt, { recursive: true }); fs.mkdirSync(other, { recursive: true });
  const msg = (id, ts, branch, u, model = 'claude-x') => JSON.stringify({ type: 'assistant', gitBranch: branch, sessionId: 's1', timestamp: ts, message: { id, model, usage: u } });
  const u = { input_tokens: 10, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 50 };
  fs.writeFileSync(path.join(dir, 's1.jsonl'), [
    msg('m1', '2026-01-01T10:00:00Z', 'f01-login', u), msg('m1', '2026-01-01T10:00:00Z', 'f01-login', u), // same message twice
    msg('m2', '2026-01-01T10:02:00Z', 'f01-login', u), msg('m3', '2026-01-01T12:00:00Z', 'f01-login', u), // 2h gap: not active
    msg('m4', '2026-01-01T12:01:00Z', 'develop', u), 'not json',
  ].join('\n'));
  fs.writeFileSync(path.join(dir, 's1', 'subagents', 'agent-a.jsonl'), msg('m5', '2026-01-01T10:01:00Z', 'f01-login', u));
  fs.writeFileSync(path.join(dir, 's1', 'subagents', 'agent-a.meta.json'), JSON.stringify({ agentType: 'tester' }));
  fs.writeFileSync(path.join(wt, 's2.jsonl'), msg('m6', '2026-01-02T10:00:00Z', 'f02-menu', u));
  fs.writeFileSync(path.join(other, 's3.jsonl'), msg('m7', '2026-01-02T10:00:00Z', 'f01-login', u));
  const dirs = transcriptDirs(root, home);
  assert.strictEqual(dirs.length, 2);
  // From a worktree with another name, the main worktree's transcripts still count.
  const fromWt = transcriptDirs(projectRoots(path.join(home, 'work', 'copia'), () => `worktree ${root}\nHEAD abc\n\nworktree ${path.join(home, 'work', 'copia')}\n`), home);
  assert.strictEqual(fromWt.length, 2);
  const r = scanUsage(dirs, ['F01', 'F02']);
  assert.strictEqual(r.F01.roles.orchestrator.messages, 3);
  assert.strictEqual(r.F01.roles.tester.messages, 1);
  assert.strictEqual(r.F01.roles.orchestrator.output, 300);
  assert.strictEqual(r.F01.activeMs, 2 * 60_000); // wall clock: the sub-agent's minute is inside it
  assert.strictEqual(r.F01.sessions, 1);
  assert.strictEqual(r.F02.roles.orchestrator.messages, 1);
  assert.strictEqual(totalOf(r.F01.roles.tester), 1160);
  fs.rmSync(home, { recursive: true, force: true });
});

check('usage.json keeps one entry per person and the board sums them', () => {
  const role = n => ({ input: 0, output: n, cacheRead: n * 10, cacheWrite: 0, messages: 1 });
  const ana = entryOf({ first: '2026-01-01T10:00:00Z', last: '2026-01-01T11:00:00Z', activeMs: 30 * 60_000, sessions: 2, roles: { orchestrator: role(100), tester: role(50) }, models: { a: 1650 } });
  let file = mergeUsage(null, 'F01', 'Ana', ana);
  file = mergeUsage(file, 'F01', 'Bruno', { ...ana, activeMinutes: 10, sessions: 1, roles: { fixer: role(10) }, models: { a: 110 } });
  file = mergeUsage(file, 'F01', 'Ana', ana); // Ana again: replaced, not added
  assert.deepStrictEqual(Object.keys(file.people), ['Ana', 'Bruno']);
  const s = sumPeople(file.people);
  assert.strictEqual(s.activeMinutes, 40);
  assert.strictEqual(s.roles.orchestrator.output, 100);
  const v = usageView(file.people);
  assert.strictEqual(v.total, 1100 + 550 + 110);
  assert.strictEqual(v.output, 160);
  assert.strictEqual(v.byRole.fixer, 110);
  assert.strictEqual(usageView({}), null);
});

console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
