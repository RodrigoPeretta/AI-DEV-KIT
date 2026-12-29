#!/usr/bin/env node
// ai-dev-kit — project status: features, what is ready, what to run next.
//
// Usage: node .claude/skills/status/scripts/status.mjs [all | F<ID>] [--json] [--write-roadmap]
//   (none)  the overview: progress, waves, in progress (who, stage, for how long), what needs
//           attention, done recently, next up (views.mjs)
//   all     every feature, one table per wave (views.mjs); docs/ROADMAP.md keeps the plain table
//   pick    what /feature shows before the user picks: one sentence and every feature by situation
//   F<ID>   one feature: who, branch, stage, what it frees, and the steps of its journal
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
import { overview, byWave, WORDS, stageCell } from './views.mjs';
import { context as teamContext, team as teamOf, parseClaims, docLang, canon } from '../../feature/scripts/team.mjs';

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
 * and its docs folder: a status past pending as is; else a journal means the build started; else whether the spec is written.
 */
export function stageOf(id, progressText, files) {
  let st = null;
  try { st = JSON.parse(progressText).features?.[id]?.status || null; } catch { /* missing or broken */ }
  if (st && st !== 'pending') return st;
  if (files.some(f => new RegExp(`^docs/${id}-[^/]+/orchestration-[^/]+\\.md$`).test(f))) return 'implementing';
  return files.some(f => new RegExp(`^docs/${id}-[^/]+/spec\\.md$`).test(f)) ? 'spec ready' : 'writing spec';
}

/** Words on the screen, in the language of the project's documents. */
export const TEXT = {
  en: {
    feature: 'Feature', wave: 'Wave', deps: 'Depends on', status: 'Status', lane: 'Lane', who: 'Who', next: 'Next',
    stage: 'Stage', since: 'Since', frees: 'Frees', features: 'Features', done: 'Done', inProgress: 'In progress',
    canStart: 'Can start', total: 'Total', you: 'you', now: 'Now', readyMark: 'ready', overview: 'Project', branch: 'Branch', issue: 'Issue', steps: 'Steps',
    waiting: 'Waiting', more: n => `and ${n} more in later waves`, nothingActive: 'Nothing in progress.', nothingReady: 'Nothing can start now.',
    noJournal: 'No journal yet (it starts with the build, after the spec).', notFound: id => `${id} is not in docs/prd_progress.json.`,
    openQuestions: 'Open questions', due: 'due', releasable: 'Done features not yet released: /release when you want a version.',
    all: 'Every feature: /status all · one feature: /status F<ID>',
    and: 'and', waitsFor: 'waits for', inProgressBy: 'in progress by', resume: 'resume', humanCheck: 'human check, then', readyToStart: 'ready to start', outline: 'outline (PRD to refine)', questions: 'open questions',
    by: (stage, who) => `${stage} · ${who}`,
    sentence: c => `${c.done} of ${c.total} features done, ${c.active} in progress, ${c.ready} ready to start and ${c.waiting} waiting for others.`,
    stages: { 'writing spec': 'writing spec', 'spec ready': 'spec ready', 'in progress': 'in progress', pending: 'pending', implementing: 'implementing', implemented: 'implemented', verified: 'verified (human check)', fail: 'failed', 'merge-blocked': 'merge blocked', done: 'done' },
  },
  pt: {
    feature: 'Feature', wave: 'Onda', deps: 'Depende de', status: 'Situação', lane: 'Faixa', who: 'Quem', next: 'Próximo passo',
    stage: 'Etapa', since: 'Desde', frees: 'Libera', features: 'Features', done: 'Concluídas', inProgress: 'Em andamento',
    canStart: 'Podem começar', total: 'Total', you: 'você', now: 'Agora', readyMark: 'pode começar', overview: 'Projeto', branch: 'Branch', issue: 'Issue', steps: 'Etapas',
    waiting: 'Esperando', more: n => `e mais ${n} em ondas seguintes`, nothingActive: 'Nada em andamento.', nothingReady: 'Nada pode começar agora.',
    noJournal: 'Ainda sem diário (ele começa na construção, depois da spec).', notFound: id => `${id} não está em docs/prd_progress.json.`,
    openQuestions: 'Perguntas abertas', due: 'prazo', releasable: 'Há features concluídas sem versão: /release quando quiser uma versão.',
    all: 'Todas as features: /status all · uma feature: /status F<ID>',
    and: 'e', waitsFor: 'espera', inProgressBy: 'em andamento com', resume: 'retomar', humanCheck: 'verificação humana, depois', readyToStart: 'pronta para começar', outline: 'esboço (PRD a refinar)', questions: 'perguntas abertas',
    by: (stage, who) => `${stage} · ${who}`,
    sentence: c => `${c.done} de ${c.total} features concluídas, ${c.active} em andamento, ${c.ready} prontas para começar e ${c.waiting} esperando outras.`,
    stages: { 'writing spec': 'escrevendo a spec', 'spec ready': 'spec pronta', 'in progress': 'em andamento', pending: 'pendente', implementing: 'implementando', implemented: 'implementada', verified: 'verificada (falta a verificação humana)', fail: 'falhou', 'merge-blocked': 'merge bloqueado', done: 'concluída' },
  },
};
const IN_FLIGHT = ['implementing', 'implemented', 'fail', 'merge-blocked', 'verified'];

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

export function computeStatus({ progress, prd, plan, testTexts, branch, aheadOfMain, claims = null, me = null, remotePr = false, merged = null }) {
  if (!progress && plan) return { ...planStatus(plan, testTexts), branch };
  if (!progress) return { stage: 'start', next: '/start-project', features: [], openQuestions: [] };
  const feats = progress.features || {};
  const outline = new Set([...(prd || '').matchAll(/^###\s+(F\d{2,3})\.[^\n]*\(outline\)/gim)].map(m => m[1]));
  const openQuestions = [...(prd || '').matchAll(/^\|\s*(Q\d+)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|\s*open\s*\|/gim)]
    .map(m => ({ id: m[1], question: m[2].trim(), affects: m[3].trim(), due: m[4].trim() }));
  const done = id => feats[id]?.status === 'done';
  const rows = Object.entries(feats).map(([id, f]) => {
    const deps = f.depends_on || [];
    // A dependency built against a stub (the user's choice, recorded in `stubs`) does not block.
    const blockedBy = deps.filter(d => !done(d) && !(f.stubs || []).includes(d));
    const questions = openQuestions.filter(q => q.affects.split(/[,\s]+/).includes(id)).map(q => q.id);
    const claim = claims?.find(c => c.feature === id) || null;
    let ready = false, next = '';
    if (f.status === 'done') next = '';
    else if (claim && claim.login !== me) next = `in progress by ${claim.login}`;
    else if (blockedBy.length && f.status !== 'verified') next = `waits for ${blockedBy.join(', ')}`;
    else if (f.status === 'verified' && mergedPr(merged, id, f, claim)) next = `/close-feature ${id}`;
    else if (f.status === 'verified') next = `human check, then /${remotePr ? 'deliver' : 'close-feature'} ${id}`;
    else if (['implementing', 'implemented', 'fail', 'merge-blocked'].includes(f.status)) next = `/feature ${id} (resume)`;
    else if (outline.has(id)) next = 'outline: /prd-writer refine';
    else if (questions.length) next = `open questions ${questions.join(', ')}: /prd-writer refine`;
    else if (blockedBy.length) next = `waits for ${blockedBy.join(', ')}`;
    else { ready = true; next = `/feature ${id}`; }
    return { id, name: f.name, wave: f.wave ?? '', depends_on: deps, blockedBy, status: f.status, icon: ICON[f.status] || '?', ready, next, branch: f.branch || null, lane: f.lane || null, who: claim?.login || null,
      slug: f.slug || null, since: claim?.since || null, sinceTs: claim?.createdAt ? Date.parse(claim.createdAt) || null : null, whoName: claim?.name || null, url: claim?.url || null, claimBranch: claim?.branch || null,
      mergedPr: f.status === 'verified' ? mergedPr(merged, id, f, claim) : null,
      active: f.status !== 'done' && (IN_FLIGHT.includes(f.status) || Boolean(claim)),
      stage: claim && claim.login !== me ? claim.stage || 'in progress' : IN_FLIGHT.includes(f.status) ? f.status : null };
  }).sort((a, b) => (a.wave - b.wave) || a.id.localeCompare(b.id, undefined, { numeric: true }));

  // Mine first: a feature in flight here, or one I claimed that is still at its spec.
  const inFlight = rows.find(r => IN_FLIGHT.includes(r.status))
    || rows.find(r => r.active && r.who && r.who === me && r.status !== 'done');
  if (inFlight && !IN_FLIGHT.includes(inFlight.status) && !inFlight.blockedBy.length) inFlight.next = `/feature ${inFlight.id} (resume)`;
  const firstReady = rows.find(r => r.ready);
  let next;
  if (inFlight) next = inFlight.next;
  else if (firstReady) next = firstReady.next;
  else if (rows.length && rows.every(r => r.status === 'done')) next = aheadOfMain ? '/release' : 'all features done';
  else next = 'nothing ready: check open questions and outlines';
  const releasable = aheadOfMain && rows.some(r => r.status === 'done');
  return { stage: 'features', branch, next, releasable, features: rows, openQuestions, team: Boolean(claims), me };
}

export function render(s, { who = true, T = TEXT.en } = {}) {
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
  lines.push(`| | ID | ${T.feature} | ${T.wave} | ${T.deps} | ${T.status} | ${T.lane} |${showWho ? ` ${T.who} |` : ''} ${T.next} |`, `|---|---|---|---|---|---|---|${showWho ? '---|' : ''}---|`);
  for (const r of s.features) {
    const theirs = r.who && r.who !== s.me && r.status !== 'done';
    const status = theirs ? r.stage || 'in progress' : r.active && r.stage ? r.stage : r.status;
    const icon = !theirs && !r.active ? r.icon : r.next.startsWith('waits for') ? '⏳' : ICON[status] || (/spec/.test(status) ? '📝' : ICON.implementing);
    lines.push(`| ${icon} | ${r.id} | ${r.name} | ${r.wave} | ${r.depends_on.join(', ') || '-'} | ${stageText(T, status)}${r.ready && !r.active ? ` (${T.readyMark})` : ''} | ${r.lane || '-'} |${showWho ? ` ${r.who || '-'} |` : ''} ${nextText(T, r.next)} |`);
  }
  lines.push(...footer(s, T));
  return lines.join('\n');
}

/** What every view of the full path ends with: open questions, release, stack, next. */
function footer(s, T) {
  const lines = [];
  if (s.openQuestions.length) {
    lines.push('', `${T.openQuestions}:`);
    for (const q of s.openQuestions) lines.push(`- ${q.id} (${q.affects}, ${T.due} ${q.due}): ${q.question}`);
  }
  if (s.releasable) lines.push('', T.releasable);
  const st = s.stack;
  if (st && !st.ok) {
    lines.push('', st.guideline
      ? `Stack skills or permissions not installed (${[...new Set([...st.missing, ...st.outdated, ...st.permissions])].join(', ')}). Run: node <kit folder>/install.mjs . --stack-skills`
      : 'No project guideline yet: run /guideline before the next feature.');
  }
  lines.push('', `${T.next}: ${nextText(T, s.next)}`);
  return lines;
}

const stageText = (T, st) => T.stages[st] || st || '-';
const feat = r => `${r.id} ${r.name}`;
const freesOf = (s, id) => s.features.filter(x => x.depends_on.includes(id)).map(x => x.id);

/** The "next" of a row in the words of T (the commands stay as they are). */
const nextText = (T, next) => (next || '-')
  .replace(/^waits for (.*)$/, (_, ids) => `${T.waitsFor} ${list(T, ids.split(', '))}`)
  .replace(/^in progress by /, `${T.inProgressBy} `)
  .replace(/^human check, then /, `${T.humanCheck} `)
  .replace(/\((resume)\)$/, `(${T.resume})`);

const list = (T, ids) => ids.length < 2 ? ids.join('') : `${ids.slice(0, -1).join(', ')} ${T.and} ${ids.at(-1)}`;

/**
 * /feature with no input: one sentence, then every feature in one table, by situation:
 * done, in progress (stage and who), ready to start, then waiting (by wave).
 */
export function pick(s, T = TEXT.en) {
  const rows = s.features;
  const group = r => r.status === 'done' ? 0 : r.active ? 1 : r.ready ? 2 : 3;
  const sorted = [...rows].sort((a, b) => group(a) - group(b));
  const c = { total: rows.length, done: 0, active: 0, ready: 0, waiting: 0 };
  for (const r of rows) c[['done', 'active', 'ready', 'waiting'][group(r)]]++;
  const lines = [T.sentence(c), '', `| | ID | ${T.feature} | ${T.wave} | ${T.status} |`, '|---|---|---|---|---|'];
  for (const r of sorted) {
    const g = group(r);
    let icon = '⏳', text;
    if (g === 0) { icon = '✅'; text = stageText(T, 'done'); }
    else if (g === 1) {
      icon = /spec/.test(r.stage || '') ? '📝' : '🔨';
      const who = r.who ? (r.who === s.me ? `${r.who} (${T.you})` : r.who) : null;
      text = who ? T.by(stageText(T, r.stage || 'in progress'), who) : stageText(T, r.stage || 'in progress');
      if (r.next.startsWith('waits for')) { icon = '⏳'; text += ` · ${T.waitsFor} ${list(T, r.blockedBy)}`; }
    } else if (g === 2) { icon = '🟢'; text = T.readyToStart; }
    else if (r.next.startsWith('waits for')) text = `${T.waitsFor} ${list(T, r.next.replace('waits for ', '').split(', '))}`;
    else if (r.next.startsWith('outline')) text = T.outline;
    else if (r.next.startsWith('open questions')) text = `${T.questions}: ${r.next.replace(/^open questions ([^:]*):.*$/, '$1')}`;
    else text = r.next || stageText(T, r.status);
    lines.push(`| ${icon} | ${r.id} | ${r.name} | ${r.wave} | ${text} |`);
  }
  lines.push(...footer(s, T).filter(l => !l.startsWith(`${T.next}:`)));
  while (lines.at(-1) === '') lines.pop();
  return lines.join('\n');
}

/** The feature of a "docs(F<ID>): <what>" commit subject, written as the PRD writes it. */
const subjectId = (subject, what) => { const m = new RegExp(`^docs\\((F\\d{2,3}[a-z]?)\\):\\s*${what}`, 'i').exec(subject || ''); return m ? canon(m[1]) : null; };

/** The Steps table of a journal (the first table under "## Steps" or "## Etapas"). */
export function journalSteps(text) {
  const lines = (text || '').replace(/\r\n/g, '\n').split('\n');
  const at = lines.findIndex(l => /^##\s+(Steps|Etapas)\b/i.test(l));
  if (at < 0) return [];
  const out = [];
  for (const l of lines.slice(at + 1)) {
    if (l.startsWith('|')) out.push(l);
    else if (out.length) break;
    else if (/^##\s/.test(l)) break;
  }
  return out;
}

/** The "Now" row of a journal's status panel ("Agora" in Portuguese). */
const journalNow = text => /^\|\s*\*\*(Now|Agora)\*\*\s*\|\s*(.+?)\s*\|\s*$/im.exec(text || '')?.[2] || null;

/** /status F<ID>: one feature in detail. info: { branch, journal } read by collectDetail. */
export function detail(s, id, info = {}, T = TEXT.en) {
  const r = s.features.find(x => x.id === canon(id));
  if (!r) return T.notFound(canon(id));
  const stage = r.status === 'done' ? 'done' : r.stage || r.status;
  const lines = [`## ${feat(r)}`, '', '| | |', '|---|---|'];
  if (r.who) lines.push(`| ${T.who} | ${r.whoName || r.who}${r.who === s.me ? ` (${T.you})` : ''} |`);
  if (info.branch) lines.push(`| ${T.branch} | \`${info.branch}\` |`);
  lines.push(`| ${T.stage} | ${r.active || r.status === 'done' ? stageCell(WORDS[T === TEXT.pt ? 'pt' : 'en'], { ...r, now: journalNow(info.journal) }) : stageText(T, stage)} |`);
  const now = journalNow(info.journal);
  if (now && r.status !== 'done') lines.push(`| ${T.now} | ${now} |`);
  if (r.since) lines.push(`| ${T.since} | ${r.since} |`);
  lines.push(`| ${T.wave} | ${r.wave} |`, `| ${T.deps} | ${r.depends_on.join(', ') || '-'} |`, `| ${T.frees} | ${freesOf(s, r.id).join(', ') || '-'} |`);
  if (r.url) lines.push(`| ${T.issue} | ${r.url} |`);
  if (r.next) lines.push(`| ${T.next} | ${nextText(T, r.next)} |`);
  const steps = journalSteps(info.journal);
  lines.push('', `### ${T.steps}`, '', ...(steps.length ? steps : [T.noJournal]));
  return lines.join('\n');
}

/**
 * The pull request merged from a feature's branch, when the project merges through pull requests:
 * its number, or null. `merged` maps a head branch to the number of its merged pull request.
 */
export function mergedPr(merged, id, f, claim) {
  if (!merged) return null;
  const names = [claim?.branch, f.branch, f.slug && `${id.toLowerCase()}-${f.slug}`].filter(Boolean);
  for (const n of names) if (merged[n]) return merged[n];
  return null;
}

/** Merged pull requests by head branch ({} without gh or offline). */
function mergedPulls() {
  try {
    const out = execFileSync('gh', ['pr', 'list', '--state', 'merged', '--limit', '100', '--json', 'number,headRefName', '-q', '.[] | "\\(.headRefName)|\\(.number)"'],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000, windowsHide: true });
    return Object.fromEntries(out.split('\n').filter(Boolean).map(l => { const [b, n] = l.split('|'); return [b, Number(n)]; }));
  } catch { return {}; }
}

/** Who claimed what, when a team works on GitHub; {} when off, offline or gh is missing. */
function teamClaims(integration = 'develop') {
  if ((process.env.AI_DEV_KIT_TEAM || '').toLowerCase() === 'off') return {};
  try {
    const ctx = teamContext(root);
    const t = teamOf(ctx);
    if (!t.enabled) return {};
    const claims = parseClaims(ctx.list(ctx.labels.claim));
    // Names as people read them: the first word of the GitHub profile name, else of the name on
    // their commits in this repository, else the login. Cached with the team.
    const names = ctx.state.names || (ctx.state.names = {});
    const ask = args => { try { return ctx.gh(args); } catch { return ''; } };
    let fromCommits = null;
    const commitName = login => {
      // One call: the recent commits, login|name; a name equal to the login (merges made by GitHub) does not count.
      fromCommits ??= ask(['api', `repos/{owner}/{repo}/commits?per_page=100&sha=${integration}`, '-q', '.[] | "\\(.author.login // "")|\\(.commit.author.name)"']).split('\n');
      return fromCommits.map(l => l.split('|')).find(([l, n]) => l === login && n && n !== login)?.[1] || '';
    };
    for (const login of new Set(claims.map(c => c.login))) {
      if (!(login in names)) names[login] = firstName(ask(['api', `users/${login}`, '-q', '.name'])) || firstName(commitName(login)) || login;
      for (const c of claims) if (c.login === login) c.name = names[login];
    }
    ctx.save();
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
  const { claims, me } = progress ? teamClaims(progress.integration_branch || 'develop') : {};
  const agents = read('AGENTS.md');
  const remotePr = /Remote:\s*\**\s*pr\b/i.test(agents || '');
  const verified = Object.values(progress?.features || {}).some(f => f.status === 'verified');
  const merged = remotePr && verified ? mergedPulls() : null;
  const s = computeStatus({ progress, prd: read('docs/PRD.md'), plan, testTexts, branch: git('branch', '--show-current'), aheadOfMain: Number(ahead) > 0, claims, me, remotePr, merged });
  if (s.stage === 'features') {
    s.stack = checkStack(root);
    // My own claimed feature before the build: the spec here tells the stage.
    for (const r of s.features) if (r.active && !r.stage) r.stage = stageOf(r.id, raw, localDocs(r.id));
  }
  s.lang = docLang(agents);
  if (s.stage === 'features' && !args.includes('--json')) enrich(s, progress);
  return s;
}

const firstName = full => String(full || '').trim().split(/\s+/)[0] || '';

/**
 * Who closed each feature and when: the `docs(F<ID>): close feature` commits of the integration
 * branch (the remote's when there is one). { F01: { by, at } }.
 */
function closings(integration) {
  const ref = git('rev-parse', '--verify', '-q', `origin/${integration}`) !== null ? `origin/${integration}` : integration;
  const out = {};
  const lines = (git('log', ref, '--format=%an|%aI|%s', '-i', '--grep=close feature', '--grep=add spec, plan and contract') || '').split('\n');
  for (const line of lines) {
    const [by, at, subject] = line.split('|');
    const id = subjectId(subject, 'close feature');
    if (id && !out[id]) out[id] = { by: firstName(by), at: String(at) };
  }
  // The oldest spec commit of a closed feature starts its build time.
  for (const line of lines) {
    const [, at, subject] = line.split('|');
    const id = subjectId(subject, 'add spec, plan and contract');
    if (id && out[id]) out[id].specAt = String(at);
  }
  return out;
}

/**
 * The size of each feature: how many criteria (list items) its sections of the PRD have.
 * A rough measure, but the only one every feature has, specified or not.
 */
export function prdSizes(prd) {
  const out = {};
  for (const m of (prd || '').replace(/\r\n/g, '\n').matchAll(/^###\s+(F\d{2,3}[a-z]?)\.[^\n]*\n([\s\S]*?)(?=^#{2,3}\s|(?![\s\S]))/gm)) {
    out[m[1]] = (out[m[1]] || 0) + (m[2].match(/^\s*[-*]\s/gm) || []).length;
  }
  return out;
}

/** What the views show beyond the status: who closed what and when; for features in progress, the journal and the last push. */
function enrich(s, progress) {
  const closed = closings(progress?.integration_branch || 'develop');
  const sizes = prdSizes(read('docs/PRD.md'));
  s.people = new Set(s.features.filter(r => r.active && r.who).map(r => r.who)).size || 1;
  for (const r of s.features) {
    r.size = sizes[r.id] || null;
    if (r.status === 'done' && closed[r.id]) {
      r.doneBy = closed[r.id].by; r.doneAt = closed[r.id].at;
      const ms = Date.parse(closed[r.id].at) - Date.parse(closed[r.id].specAt || '');
      if (ms > 0) r.buildMs = ms;
    }
    if (!r.active) continue;
    const { journal } = collectDetail(s, r.id);
    r.now = journalNow(journal);
    r.cycle = Number(/^\|\s*\*\*(?:Cycle|Ciclo)\*\*\s*\|\s*(\d+)/im.exec(journal || '')?.[1]) || null;
    const theirs = r.who && r.who !== s.me;
    const ref = [theirs && r.claimBranch && `origin/${r.claimBranch}`, !theirs && r.claimBranch, !theirs && r.branch].filter(Boolean)
      .find(x => git('rev-parse', '--verify', '-q', x) !== null);
    const ts = ref ? Number(git('log', '-1', '--format=%ct', ref)) : 0;
    r.lastTs = ts ? ts * 1000 : null;
  }
  const title = /^#\s+(?:PRD:\s*)?(.+)$/m.exec(read('docs/PRD.md') || '')?.[1]?.replace(/\s*\([^)]*\)\s*$/, '').trim();
  s.title = title || path.basename(root);
}

/** docs/<ID>-<slug>/ files in the working tree, as repository paths. */
function localDocs(id) {
  const docs = path.join(root, 'docs');
  try {
    return fs.readdirSync(docs, { withFileTypes: true }).filter(e => e.isDirectory() && e.name.startsWith(`${id}-`))
      .flatMap(e => fs.readdirSync(path.join(docs, e.name)).map(f => `docs/${e.name}/${f}`));
  } catch { return []; }
}

/** The journal of one feature: here when it is mine or local, otherwise from the claimed branch on the remote. */
export function collectDetail(s, id) {
  const r = s.features.find(x => x.id === canon(id));
  if (!r) return {};
  const latest = files => files.filter(f => new RegExp(`^docs/${r.id}-[^/]+/orchestration-[^/]+\\.md$`).test(f)).sort().pop();
  const local = latest(localDocs(r.id));
  const theirs = r.who && r.who !== s.me;
  if (local && !theirs) return { branch: r.claimBranch || r.branch, journal: read(local) };
  const ref = [theirs && r.claimBranch && `origin/${r.claimBranch}`, r.claimBranch, r.branch, r.slug && `${r.id.toLowerCase()}-${r.slug}`]
    .filter(Boolean).find(x => git('rev-parse', '--verify', '-q', x) !== null);
  if (ref) {
    const f = latest((git('ls-tree', '-r', '--name-only', ref, '--', 'docs') || '').split('\n'));
    if (f) return { branch: ref.replace(/^origin\//, ''), journal: git('show', `${ref}:${f}`) };
  }
  return { branch: r.claimBranch || r.branch, journal: local ? read(local) : null };
}

// Case-insensitive: on Windows the drive letter may come as "d:" or "D:".
const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  let s;
  try { s = collect(); } catch (e) { console.error(e.message); process.exit(1); }
  const T = TEXT[s.lang] || TEXT.en;
  const view = args.find(a => !a.startsWith('--')) || '';
  if (args.includes('--json')) console.log(JSON.stringify(s, null, 2));
  else if (s.stage !== 'features') console.log(render(s));
  else if (/^all$/i.test(view)) console.log(byWave(s, WORDS[s.lang] || WORDS.en));
  else if (/^pick$/i.test(view)) console.log(pick(s, T));
  else if (/^F\d/i.test(view)) console.log(detail(s, view, collectDetail(s, view), T));
  else console.log(overview(s, WORDS[s.lang] || WORDS.en));
  if (args.includes('--write-roadmap') && s.stage === 'features') {
    const body = `# Roadmap\n\n<!-- Generated by the status skill from docs/prd_progress.json and docs/PRD.md. Do not edit. -->\n\n${render(s, { who: false, T })}\n`;
    fs.writeFileSync(path.join(root, 'docs', 'ROADMAP.md'), body);
    console.log('\nwrote docs/ROADMAP.md');
  }
}
