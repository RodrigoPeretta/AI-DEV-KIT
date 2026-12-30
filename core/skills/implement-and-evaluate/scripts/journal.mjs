#!/usr/bin/env node
// The run journal, written the same way in every feature: file names, step rows and their times. No model.
// Usage (from the project folder):
//   node .claude/skills/implement-and-evaluate/scripts/journal.mjs ts                   the <ts> of every file name
//   node .claude/skills/implement-and-evaluate/scripts/journal.mjs new <feature-folder> "<Feature name>"
//   node .claude/skills/implement-and-evaluate/scripts/journal.mjs start <journal> "<step>"
//   node .claude/skills/implement-and-evaluate/scripts/journal.mjs end <journal> "<step>" "<role>" "<result>" [--tokens=245k] [--waited=<minutes>]
// "end" takes the time from the step's last "start" line; --waited is time spent waiting for the human
// (questions, permission prompts, a pause overnight), shown apart. Exit codes: 0 = done, 1 = misuse.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** ISO-8601 UTC, safe for file names: 2026-12-03T14-05-09Z. */
export const ts = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, 'Z').replace(/:/g, '-');
const stamp = d => d.toISOString().slice(0, 16) + 'Z';

const TEXT = {
  en: { title: 'Orchestration', steps: 'Steps', log: 'Log', inv: 'Investigations', disc: 'Discrepancies and fallbacks', head: '| Step | Role / agent | Result | Time | Tokens |', invHead: '| What | Started | How it ended |', none: '- (none yet)', now: 'Now', branch: 'Branch', cycle: 'Cycle', contract: 'Contract', review: 'Review', started: 'Started', start: 'start', end: 'end', waiting: 'waiting' },
  pt: { title: 'Orquestração', steps: 'Etapas', log: 'Registro', inv: 'Investigações', disc: 'Divergências e substituições', head: '| Etapa | Papel / agente | Resultado | Tempo | Tokens |', invHead: '| O quê | Início | Como terminou |', none: '- (nenhuma ainda)', now: 'Agora', branch: 'Branch', cycle: 'Ciclo', contract: 'Contrato', review: 'Revisão', started: 'Início', start: 'início', end: 'fim', waiting: 'esperando' },
};

/** "Generated documents" in AGENTS.md says the language of the journal. */
export const language = agents => /Generated documents[^\n]*\*\*\s*portugu/i.test(agents || '') ? 'pt' : 'en';

export function skeleton(name, lang, now = new Date()) {
  const t = TEXT[lang];
  return [`# ${t.title}: ${name}`, '', '<!-- STATUS PANEL: rewritten at every step change -->', '| | |', '|---|---|',
    `| **${t.now}** | - |`, `| **${t.branch}** | - |`, `| **${t.cycle}** | - |`, `| **${t.contract}** | - |`, `| **${t.review}** | - |`, `| **${t.started}** | ${stamp(now)} |`,
    '<!-- /STATUS PANEL -->', '', `## ${t.steps}`, t.head, '|---|---|---|---|---|', '', `## ${t.log}`, '', `## ${t.inv}`, t.invHead, '|---|---|---|', '', `## ${t.disc}`, t.none, ''].join('\n');
}

export const duration = min => { const m = Math.max(0, Math.round(min)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`; };

const langOf = text => /^## Etapas\b/m.test(text) ? 'pt' : 'en';

/** Adds a log line at the end of the Log section. */
export function addLog(text, line) {
  const t = TEXT[langOf(text)];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const at = lines.findIndex(l => l.trim() === `## ${t.log}`);
  if (at < 0) return `${text.trimEnd()}\n\n## ${t.log}\n- ${line}\n`;
  let end = at + 1;
  while (end < lines.length && !/^## /.test(lines[end])) end++;
  while (end > at + 1 && !lines[end - 1].trim()) end--;
  lines.splice(end, 0, `- ${line}`);
  return lines.join('\n');
}

export function start(text, step, now = new Date()) {
  return addLog(text, `${stamp(now)} ${TEXT[langOf(text)].start}: ${step}`);
}

/**
 * The tokens cell in one format: 245312 → 245k, "49k+168k+177k" → 394k, 1.2M stays 1.2M.
 * A sub-agent's total comes from its result as a raw number; several agents in one step are summed.
 * Anything else (words, "-") is kept as given.
 */
export function tokensCell(value) {
  const s = String(value ?? '').trim();
  if (!s || s === '-') return '-';
  const n = s.split('+').map(p => {
    const m = /^(\d+(?:[.,]\d+)?)\s*([kKmM]?)$/.exec(p.trim().replace(/_/g, ''));
    if (!m) return NaN;
    const x = parseFloat(m[1].replace(',', '.'));
    return m[2].toLowerCase() === 'm' ? x * 1e6 : m[2].toLowerCase() === 'k' ? x * 1e3 : x;
  });
  if (n.some(Number.isNaN)) return s;
  const total = n.reduce((a, b) => a + b, 0);
  return total >= 1e6 ? `${(total / 1e6).toFixed(1)}M` : total >= 1e3 ? `${Math.round(total / 1e3)}k` : String(Math.round(total));
}

/** Adds the step's row, timed from its last start line, and an end line in the log. */
export function end(text, { step, role, result, tokens = '-', waited = 0 }, now = new Date()) {
  const t = TEXT[langOf(text)];
  const starts = [...text.matchAll(new RegExp(`^- (\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}Z) ${t.start}: (.+)$`, 'gm'))].filter(m => m[2].trim() === step.trim());
  let time = '-';
  if (starts.length) {
    const total = (now - new Date(starts.at(-1)[1].replace('Z', ':00Z'))) / 60000;
    time = duration(total - waited) + (waited ? ` + ${duration(waited)} ${t.waiting}` : '');
  }
  const cell = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const row = `| ${cell(step)} | ${cell(role)} | ${cell(result)} | ${time} | ${cell(tokensCell(tokens))} |`;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const at = lines.findIndex(l => l.trim() === `## ${t.steps}`);
  if (at < 0) throw new Error(`no "## ${t.steps}" section`);
  let last = at + 1;
  while (last < lines.length && !/^\|/.test(lines[last])) last++;
  while (last + 1 < lines.length && /^\|/.test(lines[last + 1])) last++;
  lines.splice(last + 1, 0, row);
  return addLog(lines.join('\n'), `${stamp(now)} ${t.end}: ${step} (${time})`);
}

const isMain = Boolean(process.argv[1]) && import.meta.url.toLowerCase() === pathToFileURL(process.argv[1]).href.toLowerCase();
if (isMain) {
  const args = process.argv.slice(2);
  const pos = args.filter(a => !a.startsWith('--'));
  const opt = k => args.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const [cmd, file, ...rest] = pos;
  const fail = m => { console.error(m); process.exit(1); };
  if (cmd === 'ts') console.log(ts());
  else if (cmd === 'new') {
    if (!file || !rest[0]) fail('usage: journal.mjs new <feature-folder> "<Feature name>"');
    let agents = ''; try { agents = fs.readFileSync('AGENTS.md', 'utf8'); } catch { /* English */ }
    const out = path.join(file, `orchestration-${ts()}.md`);
    fs.writeFileSync(out, skeleton(rest[0], language(agents)));
    console.log(out.replace(/\\/g, '/'));
  } else if (cmd === 'start' || cmd === 'end') {
    if (!file || !rest[0] || (cmd === 'end' && rest.length < 3)) fail('usage: journal.mjs start <journal> "<step>" | end <journal> "<step>" "<role>" "<result>" [--tokens=] [--waited=]');
    const text = fs.readFileSync(file, 'utf8');
    const next = cmd === 'start' ? start(text, rest[0]) : end(text, { step: rest[0], role: rest[1], result: rest[2], tokens: opt('tokens') || '-', waited: Number(opt('waited') || 0) });
    fs.writeFileSync(file, next);
    console.log(cmd === 'end' ? next.split('\n').filter(l => l.startsWith('- ')).pop().slice(2) : 'ok');
  } else fail('usage: journal.mjs ts | new | start | end (see the header of this file)');
}
