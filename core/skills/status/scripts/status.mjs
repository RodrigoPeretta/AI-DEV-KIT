#!/usr/bin/env node
// ai-dev-kit — project status: features, what is ready, what to run next.
//
// Usage: node .claude/skills/status/scripts/status.mjs [--json] [--write-roadmap]
//
// Reads docs/prd_progress.json, docs/PRD.md (outline markers, open questions) and git;
// on the short path, the Deliveries table of docs/plan.md. With a team on GitHub
// (../../feature/scripts/team.mjs), also who claimed each feature and, from their pushed branch,
// the stage it is in; without it, nothing changes.
// Deterministic: no model involved. --write-roadmap writes docs/ROADMAP.md.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parsePlan, ruleState, isTestFile } from './plan.mjs';
import { context as teamContext, team as teamOf, parseClaims } from '../../feature/scripts/team.mjs';

const args = process.argv.slice(2);
export const root = (() => {
  try { return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return process.cwd(); }
})();
export const read = p => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return null; } };
const gitT = (timeout, ...a) => { try { return execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
export const git = (...a) => { try { return execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };

/**
 * Stage of a feature on someone else's pushed branch, from that branch's docs/prd_progress.json
 * and its docs folder: a status past pending as is, otherwise whether the spec is written yet.
 */
export function stageOf(id, progressText, files) {
  let st = null;
  try { st = JSON.parse(progressText).features?.[id]?.status || null; } catch { /* missing or broken */ }
  if (st && st !== 'pending') return st;
  return files.some(f => new RegExp(`^docs/${id}-[^/]+/spec\\.md$`).test(f)) ? 'spec ready' : 'writing spec';
}

const ICON = { pending: '⏳', implementing: '🔨', implemented: '🔨', verified: '🔍', fail: '❌', 'merge-blocked': '⛔', done: '✅' };

/**
 * Compares what the project staged in stack/skills/ with what is installed in
 * .claude/skills/, and stack/permissions.json with the settings. The project
 * guideline is read from stack/ itself, so it only has to exist.
 * Returns { ok, missing, outdated, permissions, guideline }.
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
    if (skill === 'project-guideline') continue;
    const dest = path.join(rootDir, '.claude', 'skills', rel);
    if (!fs.existsSync(dest)) missing.add(skill);
    else if (text(dest) !== text(file)) outdated.add(skill);
  }
  const guideline = fs.existsSync(path.join(src, 'project-guideline', 'SKILL.md'));
  const json = f => { try { return JSON.parse(fs.readFileSync(path.join(rootDir, f), 'utf8')); } catch { return {}; } };
  const wanted = json('stack/permissions.json'), has = json('.claude/settings.json').permissions || {};
  const permissions = ['allow', 'deny'].flatMap(k => (wanted[k] || []).filter(p => !(has[k] || []).includes(p)));
  return { ok: guideline && !missing.size && !outdated.size && !permissions.length, guideline, permissions, missing: [...missing].sort(), outdated: [...outdated].sort() };
}

/** Short path: the Deliveries table of docs/plan.md. */
export function planStatus(plan, testTexts = []) {
  const { title, approved, rules, deliveries } = parsePlan(plan, testTexts);
  const current = deliveries.find(d => d.status === 'check') || deliveries.find(d => d.status === 'building')
    || deliveries.find(d => d.status !== 'done');
  let next = '/build';
  if (!approved) next = '/build (the plan waits for approval)';
  else if (current?.status === 'check') next = `try delivery ${current.id} and answer, or /build to resume`;
  else if (current) next = `/build (delivery ${current.id})`;
  else if (deliveries.length) next = 'all deliveries done; /build <change> to change something';
  return { stage: 'plan', title, approved, next, rules, deliveries, features: [], openQuestions: [] };
}

export function computeStatus({ progress, prd, plan, testTexts, branch, aheadOfMain, claims = null, me = null }) {
  if (!progress && plan) return { ...planStatus(plan, testTexts), branch };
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
    const claim = claims?.find(c => c.feature === id) || null;
    let ready = false, next = '';
    if (f.status === 'done') next = '';
    else if (claim && claim.login !== me) next = `in progress by ${claim.login}`;
    else if (f.status === 'verified') next = `human check, then /close-feature ${id}`;
    else if (['implementing', 'implemented', 'fail', 'merge-blocked'].includes(f.status)) next = `/feature ${id} (resume)`;
    else if (outline.has(id)) next = 'outline: /prd-writer refine';
    else if (questions.length) next = `open questions ${questions.join(', ')}: /prd-writer refine`;
    else if (blockedBy.length) next = `waits for ${blockedBy.join(', ')}`;
    else { ready = true; next = `/feature ${id}`; }
    return { id, name: f.name, wave: f.wave ?? '', depends_on: deps, status: f.status, icon: ICON[f.status] || '?', ready, next, branch: f.branch || null, lane: f.lane || null, who: claim?.login || null, stage: claim?.stage || null };
  }).sort((a, b) => (a.wave - b.wave) || a.id.localeCompare(b.id, undefined, { numeric: true }));

  const inFlight = rows.find(r => ['implementing', 'implemented', 'fail', 'merge-blocked', 'verified'].includes(r.status));
  const firstReady = rows.find(r => r.ready);
  let next;
  if (inFlight) next = inFlight.next;
  else if (firstReady) next = firstReady.next;
  else if (rows.length && rows.every(r => r.status === 'done')) next = aheadOfMain ? '/release' : 'all features done';
  else next = 'nothing ready: check open questions and outlines';
  const releasable = aheadOfMain && rows.some(r => r.status === 'done');
  return { stage: 'features', branch, next, releasable, features: rows, openQuestions, team: Boolean(claims), me };
}

export function render(s, { who = true } = {}) {
  if (s.stage === 'start') return 'No docs/prd_progress.json yet. Next: /start-project';
  if (s.stage === 'plan') {
    const lines = ['| # | Delivery | Status | Rules with a test |', '|---|---|---|---|'];
    for (const d of s.deliveries) lines.push(`| ${d.id} | ${d.name} | ${d.status} | ${d.status === 'pending' ? '-' : `${d.rules.filter(r => r.tests).length} of ${d.rules.length}`} |`);
    const untested = s.deliveries.filter(d => ['building', 'check'].includes(d.status)).flatMap(d => d.rules.filter(r => ruleState(d, r) === 'untested').map(r => r.id));
    if (untested.length) lines.push('', `Rules without a test in the current delivery: ${[...new Set(untested)].join(', ')}`);
    lines.push('', `Next: ${s.next}`);
    return lines.join('\n');
  }
  const lines = [];
  const showWho = who && s.team;
  lines.push(`| | ID | Feature | Wave | Depends on | Status | Lane |${showWho ? ' Who |' : ''} Next |`, `|---|---|---|---|---|---|---|${showWho ? '---|' : ''}---|`);
  for (const r of s.features) {
    const theirs = r.who && r.who !== s.me && r.status !== 'done';
    const status = theirs ? r.stage || 'in progress' : r.status;
    const icon = !theirs ? r.icon : ICON[status] || (/spec/.test(status) ? '📝' : ICON.implementing);
    lines.push(`| ${icon} | ${r.id} | ${r.name} | ${r.wave} | ${r.depends_on.join(', ') || '-'} | ${status}${r.ready ? ' (ready)' : ''} | ${r.lane || '-'} |${showWho ? ` ${r.who || '-'} |` : ''} ${r.next || '-'} |`);
  }
  if (s.openQuestions.length) {
    lines.push('', 'Open questions:');
    for (const q of s.openQuestions) lines.push(`- ${q.id} (${q.affects}, due ${q.due}): ${q.question}`);
  }
  if (s.releasable) lines.push('', 'Done features not yet released: /release when you want a version.');
  const st = s.stack;
  if (st && !st.ok) {
    lines.push('', st.guideline
      ? `Stack skills or permissions not installed (${[...new Set([...st.missing, ...st.outdated, ...st.permissions])].join(', ')}). Run: node <kit folder>/install.mjs . --stack-skills`
      : 'No project guideline yet: run /guideline before the next feature.');
  }
  lines.push('', `Next: ${s.next}`);
  return lines.join('\n');
}

/** Who claimed what, when a team works on GitHub; {} when off, offline or gh is missing. */
function teamClaims() {
  if ((process.env.AI_DEV_KIT_TEAM || '').toLowerCase() === 'off') return {};
  try {
    const ctx = teamContext(root);
    const t = teamOf(ctx);
    if (!t.enabled) return {};
    const claims = parseClaims(ctx.list(ctx.labels.claim));
    const theirs = claims.filter(c => c.login !== t.me && c.branch);
    // Their stage lives on their pushed branch: one fetch, then read it there. Offline: no stage.
    if (theirs.length && gitT(20000, 'fetch', '-q', '--prune', 'origin') !== null) {
      for (const c of theirs) {
        const ref = `origin/${c.branch}`;
        if (git('rev-parse', '--verify', '-q', ref) === null) continue;
        c.stage = stageOf(c.feature, git('show', `${ref}:docs/prd_progress.json`), (git('ls-tree', '-r', '--name-only', ref, '--', 'docs') || '').split('\n'));
      }
    }
    return { claims, me: t.me };
  } catch { return {}; }
}

/** Reads the project and computes its status. */
export function collect() {
  let progress = null;
  const raw = read('docs/prd_progress.json');
  if (raw) { try { progress = JSON.parse(raw); } catch { throw new Error('docs/prd_progress.json is not valid JSON'); } }
  const plan = read('docs/plan.md');
  const testTexts = plan && !progress
    ? (git('ls-files', '-c', '-o', '--exclude-standard') || '').split('\n').filter(isTestFile).map(f => read(f) || '')
    : [];
  const ahead = git('rev-list', '--count', `main..${progress?.integration_branch || 'develop'}`);
  const { claims, me } = progress ? teamClaims() : {};
  const s = computeStatus({ progress, prd: read('docs/PRD.md'), plan, testTexts, branch: git('branch', '--show-current'), aheadOfMain: Number(ahead) > 0, claims, me });
  if (s.stage === 'features') s.stack = checkStack(root);
  return s;
}

// Case-insensitive: on Windows the drive letter may come as "d:" or "D:".
const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  let s;
  try { s = collect(); } catch (e) { console.error(e.message); process.exit(1); }
  if (args.includes('--json')) console.log(JSON.stringify(s, null, 2));
  else console.log(render(s));
  if (args.includes('--write-roadmap') && s.stage === 'features') {
    const body = `# Roadmap\n\n<!-- Generated by the status skill from docs/prd_progress.json and docs/PRD.md. Do not edit. -->\n\n${render(s, { who: false })}\n`;
    fs.writeFileSync(path.join(root, 'docs', 'ROADMAP.md'), body);
    console.log('\nwrote docs/ROADMAP.md');
  }
}
