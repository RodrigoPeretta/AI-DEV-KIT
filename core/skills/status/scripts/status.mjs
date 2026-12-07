#!/usr/bin/env node
// ai-dev-kit — project status: features, what is ready, what to run next.
//
// Usage: node .claude/skills/status/scripts/status.mjs [--json] [--write-roadmap]
//
// Reads docs/prd_progress.json, docs/PRD.md (outline markers, open questions) and git;
// on the short path, the Deliveries table of docs/plan.md.
// Deterministic: no model involved. --write-roadmap writes docs/ROADMAP.md.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const root = (() => {
  try { return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return process.cwd(); }
})();
const read = p => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return null; } };
const git = (...a) => { try { return execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };

const ICON = { pending: '⏳', implementing: '🔨', implemented: '🔨', verified: '🔍', fail: '❌', 'merge-blocked': '⛔', done: '✅' };

/**
 * Compares what the project staged in stack/skills/ with what is installed in
 * .claude/skills/. Returns { ok, missing, outdated, guideline }.
 */
export function checkStack(rootDir) {
  const src = path.join(rootDir, 'stack', 'skills');
  const walk = d => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : [])
    .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  // Line endings differ between a Windows checkout and the installed copy.
  const text = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const missing = new Set(), outdated = new Set();
  for (const file of walk(src)) {
    const rel = path.relative(src, file);
    const skill = rel.split(path.sep)[0];
    const dest = path.join(rootDir, '.claude', 'skills', rel);
    if (!fs.existsSync(dest)) missing.add(skill);
    else if (text(dest) !== text(file)) outdated.add(skill);
  }
  const guideline = fs.existsSync(path.join(src, 'project-guideline', 'SKILL.md'));
  return { ok: guideline && !missing.size && !outdated.size, guideline, missing: [...missing].sort(), outdated: [...outdated].sort() };
}

/** Short path: the Deliveries table of docs/plan.md. */
export function planStatus(plan) {
  const approved = /^Approved:[ \t]*[^\s<]/m.test(plan);
  const section = plan.split(/^## Deliveries[ \t]*\r?$/m)[1]?.split(/^## /m)[0] || '';
  const deliveries = section.split(/\r?\n/)
    .filter(l => /^\|\s*\d+\s*\|/.test(l))
    .map(l => l.split('|').slice(1, -1).map(c => c.trim()))
    .map(c => ({ id: c[0], name: c[1], status: c[c.length - 1].toLowerCase() }));
  const current = deliveries.find(d => d.status === 'check') || deliveries.find(d => d.status === 'building')
    || deliveries.find(d => d.status !== 'done');
  let next = '/build';
  if (!approved) next = '/build (the plan waits for approval)';
  else if (current?.status === 'check') next = `try delivery ${current.id} and answer, or /build to resume`;
  else if (current) next = `/build (delivery ${current.id})`;
  else if (deliveries.length) next = 'all deliveries done; /build <change> to change something';
  return { stage: 'plan', approved, next, deliveries, features: [], openQuestions: [] };
}

export function computeStatus({ progress, prd, plan, branch, aheadOfMain }) {
  if (!progress && plan) return { ...planStatus(plan), branch };
  if (!progress) return { stage: 'start', next: '/start-project', features: [], openQuestions: [] };
  const feats = progress.features || {};
  const outline = new Set([...(prd || '').matchAll(/^###\s+(F\d{2,3})\.[^\n]*\(outline\)/gim)].map(m => m[1]));
  const openQuestions = [...(prd || '').matchAll(/^\|\s*(Q\d+)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|\s*open\s*\|/gim)]
    .map(m => ({ id: m[1], question: m[2].trim(), affects: m[3].trim(), due: m[4].trim() }));
  const done = id => feats[id]?.status === 'done';
  const rows = Object.entries(feats).map(([id, f]) => {
    const deps = f.depends_on || [];
    const blockedBy = deps.filter(d => !done(d));
    const questions = openQuestions.filter(q => q.affects.split(/[,\s]+/).includes(id)).map(q => q.id);
    let ready = false, next = '';
    if (f.status === 'done') next = '';
    else if (f.status === 'verified') next = `human check, then /close-feature ${id}`;
    else if (['implementing', 'implemented', 'fail', 'merge-blocked'].includes(f.status)) next = `/feature ${id} (resume)`;
    else if (outline.has(id)) next = 'outline: /prd-writer refine';
    else if (questions.length) next = `open questions ${questions.join(', ')}: /prd-writer refine`;
    else if (blockedBy.length) next = `waits for ${blockedBy.join(', ')}`;
    else { ready = true; next = `/feature ${id}`; }
    return { id, name: f.name, wave: f.wave ?? '', depends_on: deps, status: f.status, icon: ICON[f.status] || '?', ready, next, branch: f.branch || null };
  }).sort((a, b) => (a.wave - b.wave) || a.id.localeCompare(b.id, undefined, { numeric: true }));

  const inFlight = rows.find(r => ['implementing', 'implemented', 'fail', 'merge-blocked', 'verified'].includes(r.status));
  const firstReady = rows.find(r => r.ready);
  let next;
  if (inFlight) next = inFlight.next;
  else if (firstReady) next = firstReady.next;
  else if (rows.length && rows.every(r => r.status === 'done')) next = aheadOfMain ? '/release' : 'all features done';
  else next = 'nothing ready: check open questions and outlines';
  const releasable = aheadOfMain && rows.some(r => r.status === 'done');
  return { stage: 'features', branch, next, releasable, features: rows, openQuestions };
}

function render(s) {
  if (s.stage === 'start') return 'No docs/prd_progress.json yet. Next: /start-project';
  if (s.stage === 'plan') {
    return ['| # | Delivery | Status |', '|---|---|---|', ...s.deliveries.map(d => `| ${d.id} | ${d.name} | ${d.status} |`), '', `Next: ${s.next}`].join('\n');
  }
  const lines = [];
  lines.push('| | ID | Feature | Wave | Depends on | Status | Next |', '|---|---|---|---|---|---|---|');
  for (const r of s.features) {
    lines.push(`| ${r.icon} | ${r.id} | ${r.name} | ${r.wave} | ${r.depends_on.join(', ') || '-'} | ${r.status}${r.ready ? ' (ready)' : ''} | ${r.next || '-'} |`);
  }
  if (s.openQuestions.length) {
    lines.push('', 'Open questions:');
    for (const q of s.openQuestions) lines.push(`- ${q.id} (${q.affects}, due ${q.due}): ${q.question}`);
  }
  if (s.releasable) lines.push('', 'Done features not yet released: /release when you want a version.');
  const st = s.stack;
  if (st && !st.ok) {
    lines.push('', st.guideline
      ? `Stack skills not installed or outdated (${[...new Set([...st.missing, ...st.outdated])].join(', ')}). Run: node <kit folder>/install.mjs . --stack-skills`
      : 'No project guideline yet: run /guideline before the next feature.');
  }
  lines.push('', `Next: ${s.next}`);
  return lines.join('\n');
}

// Case-insensitive: on Windows the drive letter may come as "d:" or "D:".
const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  let progress = null;
  const raw = read('docs/prd_progress.json');
  if (raw) { try { progress = JSON.parse(raw); } catch { console.error('docs/prd_progress.json is not valid JSON'); process.exit(1); } }
  const integration = progress?.integration_branch || 'develop';
  const ahead = git('rev-list', '--count', `main..${integration}`);
  const s = computeStatus({ progress, prd: read('docs/PRD.md'), plan: read('docs/plan.md'), branch: git('branch', '--show-current'), aheadOfMain: Number(ahead) > 0 });
  if (s.stage === 'features') s.stack = checkStack(root);
  if (args.includes('--json')) console.log(JSON.stringify(s, null, 2));
  else console.log(render(s));
  if (args.includes('--write-roadmap') && s.stage === 'features') {
    const body = `# Roadmap\n\n<!-- Generated by the status skill from docs/prd_progress.json and docs/PRD.md. Do not edit. -->\n\n${render(s)}\n`;
    fs.writeFileSync(path.join(root, 'docs', 'ROADMAP.md'), body);
    console.log('\nwrote docs/ROADMAP.md');
  }
}
