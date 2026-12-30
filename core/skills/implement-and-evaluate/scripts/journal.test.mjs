// Run: node core/skills/implement-and-evaluate/scripts/journal.test.mjs
import assert from 'node:assert';
import { ts, skeleton, language, duration, start, end, tokensCell } from './journal.mjs';
import { journalSteps } from '../../status/scripts/status.mjs';

const at = s => new Date(`2026-12-24T${s}:00Z`);

const tests = [
  ['one file-name timestamp', () => assert.strictEqual(ts(new Date('2026-12-03T14:05:09.123Z')), '2026-12-03T14-05-09Z')],
  ['the journal follows the documents language', () => {
    assert.strictEqual(language('- Generated documents (PRD, ...): **Portuguese (pt-BR)**'), 'pt');
    assert.strictEqual(language('- Generated documents (PRD, ...): **English**'), 'en');
    assert.strictEqual(language(null), 'en');
    assert.match(skeleton('F05 Matrícula', 'pt'), /^# Orquestração: F05 Matrícula[\s\S]*## Etapas\n\| Etapa \|/);
  }],
  ['durations', () => { assert.strictEqual(duration(9.4), '9m'); assert.strictEqual(duration(125), '2h05m'); assert.strictEqual(duration(-3), '0m'); }],
  ['a step is timed from its start, rows in order, /status reads them', () => {
    let j = skeleton('F01 Login', 'en', at('10:00'));
    j = start(j, '2 Tests', at('10:00'));
    j = end(j, { step: '2 Tests', role: 'tester', result: '61 tests red', tokens: '106k' }, at('10:09'));
    j = start(j, '3 Implement', at('10:10'));
    j = end(j, { step: '3 Implement', role: 'developer', result: 'a | b' }, at('11:20'));
    const rows = journalSteps(j);
    assert.strictEqual(rows.length, 4);
    assert.match(rows[2], /^\| 2 Tests \| tester \| 61 tests red \| 9m \| 106k \|$/);
    assert.match(rows[3], /\| a \\\| b \| 1h10m \| - \|$/);
    assert.match(j, /## Log\n- 2026-12-24T10:00Z start: 2 Tests\n- 2026-12-24T10:09Z end: 2 Tests \(9m\)/);
  }],
  ['waiting for the human is shown apart', () => {
    let j = start(skeleton('F04 Rede', 'pt'), '2 Testes', at('01:00'));
    j = end(j, { step: '2 Testes', role: 'tester', result: 'ok', waited: 462 }, at('08:53'));
    assert.match(j, /\| 11m \+ 7h42m esperando \|/);
  }],
  ['the last start of a repeated step counts', () => {
    let j = start(skeleton('X', 'en'), '5 Fix', at('09:00'));
    j = start(j, '5 Fix', at('10:00'));
    assert.match(end(j, { step: '5 Fix', role: 'fixer', result: 'ok' }, at('10:05')), /\| 5m \|/);
  }],
  ['no start line: time unknown, not invented', () => assert.match(end(skeleton('X', 'en'), { step: '1 Preflight', role: 'o', result: 'ok' }), /\| ok \| - \| - \|/)],
  ['tokens in one format', () => {
    assert.strictEqual(tokensCell('245312'), '245k');
    assert.strictEqual(tokensCell('49k+168k+177k'), '394k');
    assert.strictEqual(tokensCell(1234567), '1.2M');
    assert.strictEqual(tokensCell('-'), '-');
    assert.strictEqual(tokensCell('n/a'), 'n/a');
    assert.match(end(start(skeleton('X', 'en'), 'a', at('10:00')), { step: 'a', role: 'r', result: 'ok', tokens: '106000' }, at('10:01')), /\| 106k \|/);
  }],
  ['Windows line endings', () => assert.strictEqual(journalSteps(end(start(skeleton('X', 'en').replace(/\n/g, '\r\n'), 'a', at('10:00')), { step: 'a', role: 'r', result: 'ok' }, at('10:01'))).length, 3)],
];

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log(`ok - ${name}`); } catch (e) { failed++; console.log(`not ok - ${name}\n  ${e.message}`); }
}
if (failed) process.exit(1);
