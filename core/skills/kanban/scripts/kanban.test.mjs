// Tests for kanban.mjs. Run: node core/skills/kanban/scripts/kanban.test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  columnOf, parseSpec, countPhases, countCriteria, reportResult, stampOf, debtFor, decisionsOf, prdSections, githubBase, renderPage, hrefTo,
} from './kanban.mjs';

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

console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
