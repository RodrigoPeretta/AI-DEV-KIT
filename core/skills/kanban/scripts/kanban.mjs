#!/usr/bin/env node
// ai-dev-kit — /kanban: every feature on a board in the browser, read-only.
//
// Usage: node .claude/skills/kanban/scripts/kanban.mjs [--out=<file>] [--no-open]
//
// Writes one HTML file (default docs/kanban.html, kept out of git) with the data inside it:
// no server, no library, works offline. The status comes from the status skill (the same
// computation as /status); this script adds what each feature has on disk or on its branch:
// PRD section, spec and rules, plan, contract, journal, evaluations, reviews, human checks,
// screenshots, technical debt, decisions, ADRs, commits and links to GitHub; and the token
// usage of each feature (docs/<ID>-*/usage.json, recorded at /close-feature by each person,
// plus this machine's Claude Code transcripts: see usage.mjs). The page is a management view:
// summary, board, feature table, tokens, decisions, debt and a timeline.

import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { collect, collectDetail, root, read, git, TEXT } from '../../status/scripts/status.mjs';
import { stageIndex, WORDS } from '../../status/scripts/views.mjs';
import { transcriptDirs, projectRoots, scanUsage, entryOf, sumPeople, totalOf } from './usage.mjs';

const MAX_DOC = 120_000; // characters of one document embedded in the page

export const COLUMN_KEYS = ['waiting', 'ready', 'spec', 'build', 'check', 'done'];

/** The column of a feature on the board, from the row computed by status. */
export function columnOf(r) {
  if (r.status === 'done') return 'done';
  if (r.active && (r.next || '').startsWith('waits for')) return 'waiting';
  if (r.active) {
    if (r.stage === 'verified' || r.status === 'verified') return 'check';
    if (/spec/.test(r.stage || '')) return 'spec';
    return 'build';
  }
  return r.ready ? 'ready' : 'waiting';
}

/** spec.md: its overview (first paragraph under the first section), its rules (R1...) and how many S items. */
export function parseSpec(text) {
  const t = (text || '').replace(/\r\n/g, '\n');
  const rules = [...t.matchAll(/^[-*]\s+\*\*(R\d+[a-z]?)\.?\*\*\.?\s*(.*)$/gm)].map(m => ({ id: m[1], text: m[2].trim() }));
  const sItems = new Set([...t.matchAll(/^[-*]\s+\*\*(S\d+[a-z]?)\.?\*\*/gm)].map(m => m[1])).size;
  const first = /^##\s+[^\n]*\n+([\s\S]*?)(?=\n##\s|(?![\s\S]))/m.exec(t)?.[1] || '';
  const overview = first.split(/\n{2,}/).map(p => p.trim()).filter(p => p && !p.startsWith('|')).slice(0, 2).join('\n\n');
  return { rules, sItems, overview };
}

/** plan.md: how many phases. */
export const countPhases = text => new Set([...(text || '').matchAll(/^(?:#{2,4}\s+|\*\*|[-*]\s+\*\*|\d+\.\s+\*\*)(?:Fase|Phase)\s+(\d+)/gim)].map(m => m[1])).size;

/** contract.md: the distinct criterion IDs (API-HOST-03, UI-LOOK-01...) it lists. */
export const countCriteria = text =>
  new Set([...(text || '').matchAll(/^(?:#{2,5}\s+|[-*]\s+\*\*|\|\s*)`?\**([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d{2,}[a-z]?)\b/gm)].map(m => m[1])).size;

/** The result line of an evaluation, a review or a human check. */
export function reportResult(text) {
  const t = text || '';
  const field = name => new RegExp(`\\*\\*(?:${name}):\\*\\*\\s*([^*\\n]+?)(?:\\s{2,}|\\s*\\*\\*|$)`, 'im').exec(t)?.[1]?.trim() || '';
  const result = field('Status|Situação|Veredito|Verdict|Result|Resultado');
  const scope = field('Scope|Escopo');
  const approved = /^\*\*((?:Aprovad[oa]|Approved)[^*]*)\*\*/im.exec(t)?.[1]?.trim() || '';
  return { result: result || approved, scope };
}

/** The timestamp in a report's file name (…-2026-12-30T14-45-01Z.md) as an ISO date. */
export const stampOf = name => {
  const m = /(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z/.exec(name);
  return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z` : '';
};

/** Rows of a markdown table, as objects keyed by the header cells (lowercase). */
export function tableRows(text) {
  const lines = (text || '').replace(/\r\n/g, '\n').split('\n').filter(l => /^\s*\|/.test(l));
  const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim());
  if (lines.length < 2) return [];
  const head = cells(lines[0]).map(h => h.toLowerCase());
  return lines.slice(1).filter(l => !/^\s*\|[\s|:-]+\|\s*$/.test(l)).map(l => {
    const c = cells(l);
    return Object.fromEntries(head.map((h, i) => [h, c[i] || '']));
  });
}

/** The steps table of a journal (| Step | Role / agent | Result | Time | Tokens |). */
export function stepRows(text) {
  const lines = (text || '').replace(/\r\n/g, '\n').split('\n');
  const at = lines.findIndex(l => /^\|\s*(Step|Etapa)\s*\|/i.test(l));
  if (at < 0) return [];
  const block = [];
  for (let i = at; i < lines.length && /^\s*\|/.test(lines[i]); i++) block.push(lines[i]);
  return tableRows(block.join('\n')).map(r => {
    const v = Object.values(r);
    return { step: v[0] || '', role: v[1] || '', result: v[2] || '', time: v[3] || '', tokens: v[4] || '' };
  }).filter(r => r.step);
}

/** Every row of docs/tech-debt.md, with the feature it came from when the origin names one. */
export function allDebt(text) {
  const pick = (row, re) => Object.entries(row).find(([k]) => re.test(k))?.[1] || '';
  return tableRows(text).map(r => {
    const origin = pick(r, /^(origin|origem|source|fonte)$/);
    return {
      date: pick(r, /^(date|data)$/), origin, item: pick(r, /^item$/), why: pick(r, /^(why|por que)/),
      when: pick(r, /^(when|quando)/), status: pick(r, /^(status|situação)$/), feature: /^(F\d+\w*)\//.exec(origin)?.[1] || null,
    };
  }).filter(r => r.item);
}

/** Front matter fields (one line each) and the first heading of a markdown file. */
export function frontMatter(text) {
  const t = (text || '').replace(/\r\n/g, '\n');
  const fm = /^---\n([\s\S]*?)\n---/.exec(t)?.[1] || '';
  const out = {};
  for (const m of fm.matchAll(/^(\w[\w-]*):\s*(.*)$/gm)) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  const list = v => (/^\[(.*)\]$/.exec(v || '')?.[1] || '').split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  out.featureList = list(out.features);
  out.heading = /^#\s+(.+)$/m.exec(t.slice(fm ? fm.length + 8 : 0))?.[1]?.trim() || '';
  return out;
}

/** Usage of a feature for the page: totals, by role, models, active time, who. */
export function usageView(people) {
  if (!people || !Object.keys(people).length) return null;
  const s = sumPeople(people);
  const byRole = Object.fromEntries(Object.entries(s.roles).map(([r, o]) => [r, totalOf(o)]));
  const sum = k => Object.values(s.roles).reduce((n, o) => n + (o[k] || 0), 0);
  return {
    total: Object.values(byRole).reduce((a, b) => a + b, 0), output: sum('output'), cacheRead: sum('cacheRead'),
    fresh: sum('input') + sum('cacheWrite'), messages: sum('messages'), byRole, models: s.models,
    activeMinutes: s.activeMinutes, sessions: s.sessions, first: s.first, last: s.last, people: s.people,
  };
}

/** docs/tech-debt.md: the debt this feature left (origin F<ID>/...) and the debt scheduled for it. */
export function debtFor(id, text) {
  const pick = (row, re) => Object.entries(row).find(([k]) => re.test(k))?.[1] || '';
  const rows = tableRows(text).map(r => ({
    date: pick(r, /^(date|data)$/), origin: pick(r, /^(origin|origem|source|fonte)$/), item: pick(r, /^item$/),
    when: pick(r, /^(when|quando)/), status: pick(r, /^(status|situação)$/),
  })).filter(r => r.item);
  const mine = new RegExp(`^${id}/`);
  const named = new RegExp(`\\b${id}\\b`);
  const from = rows.filter(r => mine.test(r.origin));
  const scheduled = rows.filter(r => !mine.test(r.origin) && (named.test(r.status) || named.test(r.when)));
  return { from, scheduled };
}

/** A decisions file that lists this feature in its front matter: status and its TD titles. */
export function decisionsOf(id, text) {
  const fm = /^---\n([\s\S]*?)\n---/.exec((text || '').replace(/\r\n/g, '\n'))?.[1] || '';
  const feats = /^features:\s*\[([^\]]*)\]/m.exec(fm)?.[1]?.split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')) || [];
  if (!feats.includes(id)) return null;
  const status = /^status:\s*(.+)$/m.exec(fm)?.[1]?.trim() || '';
  const tds = [...text.matchAll(/^##\s+(TD-\d+)[:.]?\s*(.*)$/gm)].map(m => ({ id: m[1], title: m[2].trim() }));
  return { status, tds };
}

/** The sections of the PRD about a feature (### F<ID>. ...), joined. */
export function prdSections(id, prd) {
  const t = (prd || '').replace(/\r\n/g, '\n');
  const re = new RegExp(`^###\\s+${id}\\.[^\\n]*\\n[\\s\\S]*?(?=^#{2,3}\\s|(?![\\s\\S]))`, 'gm');
  return [...t.matchAll(re)].map(m => m[0].trim()).join('\n\n');
}

/** https://github.com/<owner>/<repo> from the origin remote, or null. */
export function githubBase(url) {
  const m = /github\.com[:/]([^/]+)\/(.+?)(?:\.git)?\/?$/.exec(url || '');
  return m ? `https://github.com/${m[1]}/${m[2]}` : null;
}

const clip = s => (s && s.length > MAX_DOC ? `${s.slice(0, MAX_DOC)}\n\n…` : s || '');
const toPosix = p => p.split(path.sep).join('/');
/** A link from the page to a local file: relative when it can be, else a file:// URL (another drive). */
export const hrefTo = (fromDir, abs) => { const rel = path.relative(fromDir, abs); return path.isAbsolute(rel) ? pathToFileURL(abs).href : toPosix(rel).split('/').map(encodeURIComponent).join('/'); };

function walk(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
  } catch { return []; }
}

/** Where a feature's documents are: this working tree (mine, or merged here), else its branch on the remote. */
function sourceFor(s, r, integration) {
  const docs = path.join(root, 'docs');
  let dirs = [];
  try { dirs = fs.readdirSync(docs, { withFileTypes: true }).filter(e => e.isDirectory() && e.name.startsWith(`${r.id}-`)).map(e => e.name); } catch { /* no docs */ }
  const local = dirs.flatMap(d => walk(path.join(docs, d))).map(f => toPosix(path.relative(root, f)));
  const theirs = r.who && r.who !== s.me && r.status !== 'done';
  const here = git('branch', '--show-current') || integration;
  if (local.length && !theirs) return { files: local, text: f => read(f), ref: r.status === 'done' ? integration : here, local: true };
  const ref = [theirs && r.claimBranch && `origin/${r.claimBranch}`, r.claimBranch && `origin/${r.claimBranch}`, r.branch && `origin/${r.branch}`, r.claimBranch, r.branch]
    .filter(Boolean).find(x => git('rev-parse', '--verify', '-q', x) !== null);
  if (ref) {
    const files = (git('ls-tree', '-r', '--name-only', ref, '--', 'docs') || '').split('\n').filter(f => f.startsWith(`docs/${r.id}-`));
    if (files.length) return { files, text: f => git('show', `${ref}:${f}`), ref: ref.replace(/^origin\//, ''), local: false };
  }
  return { files: local, text: f => read(f), ref: here, local: true };
}

/** Everything the board shows about one feature. */
function featureData(s, r, ctx) {
  const { integration, repo, outDir, prd, debtText, decisionFiles, T, lang } = ctx;
  const src = sourceFor(s, r, integration);
  const url = f => repo ? `${repo}/blob/${encodeURI(src.ref)}/${f.split('/').map(encodeURIComponent).join('/')}` : (src.local ? hrefTo(outDir, path.join(root, f)) : null);
  const entry = f => f ? { name: f.split('/').slice(2).join('/') || f, path: f, url: url(f) } : null;
  const top = src.files.filter(f => f.split('/').length === 3);
  const named = n => top.find(f => f.endsWith(`/${n}`)) || null;
  const latest = re => top.filter(f => re.test(f.split('/').pop())).sort();
  const reports = re => latest(re).map(f => { const t = src.text(f) || ''; return { ...entry(f), when: stampOf(f), ...reportResult(t) }; }).reverse();

  const specPath = named('spec.md'), planPath = named('plan.md'), contractPath = named('contract.md');
  const journals = latest(/^orchestration-.*\.md$/);
  const journalPath = journals.at(-1) || null;
  const specMd = specPath ? src.text(specPath) : '';
  const spec = parseSpec(specMd);
  const planMd = planPath ? src.text(planPath) : '';
  const contractMd = contractPath ? src.text(contractPath) : '';
  const journalMd = journalPath ? src.text(journalPath) : (r.active ? collectDetail(s, r.id).journal || '' : '');
  const evals = reports(/^eval-report-.*\.md$/);
  const reviews = reports(/^review-report-.*\.md$/);
  const humanChecks = reports(/^human-check-.*\.md$/);
  const images = src.files.filter(f => /\.(png|jpe?g|webp|gif)$/i.test(f));
  // The screenshots of the latest evaluation that has any.
  const lastShotDir = [...new Set(images.map(f => f.split('/').slice(0, -1).join('/')))].sort().pop();
  const shots = images.filter(f => lastShotDir && f.startsWith(`${lastShotDir}/`)).map(f => {
    const local = src.local && fs.existsSync(path.join(root, f));
    const rel = local ? hrefTo(outDir, path.join(root, f)) : null;
    return { name: f.split('/').pop(), src: rel, href: rel || url(f) };
  });

  const now = /^\|\s*\*\*(?:Now|Agora)\*\*\s*\|\s*(.+?)\s*\|\s*$/im.exec(journalMd || '')?.[1];
  const real = x => (x && x.trim() !== '-' ? x : null);
  const row = { ...r, now: real(r.now) || real(now) };
  const col = columnOf(r);
  const stageIdx = stageIndex(row);
  const waitText = ids => `${T.waitsFor} ${ids.join(', ')}`;
  let reason = '';
  if ((r.next || '').startsWith('waits for')) reason = waitText(r.next.replace('waits for ', '').split(', '));
  else if ((r.next || '').startsWith('outline')) reason = T.outline;
  else if ((r.next || '').startsWith('open questions')) reason = `${T.questions}: ${r.next.replace(/^open questions ([^:]*):.*$/, '$1')}`;
  else if ((r.next || '').startsWith('in progress by')) reason = r.next.replace('in progress by', T.inProgressBy);
  const stage = r.status === 'done' ? 'done' : r.active ? r.stage || 'in progress' : null;
  const stageText = stage ? T.stages[stage] || stage : col === 'ready' ? T.readyToStart : reason || T.stages.pending;

  const alerts = [];
  const A = ctx.W;
  if (r.status === 'fail') alerts.push({ level: 'bad', short: A.failed, text: A.failedLong });
  if (r.status === 'merge-blocked') alerts.push({ level: 'bad', short: A.mergeBlocked, text: A.mergeBlockedLong });
  const cycle = r.cycle || null;
  if ((cycle || r.cycles || 0) >= 3 && r.status !== 'done') alerts.push({ level: 'warn', short: A.thirdCycle, text: A.thirdCycleLong });
  if (r.active && r.lastTs && Date.now() - r.lastTs > 24 * 36e5 && r.status !== 'verified' && !r.blockedBy.length)
    alerts.push({ level: 'warn', short: A.noPush, text: A.noPushLong(Math.round((Date.now() - r.lastTs) / 36e5)) });
  const failure = r.status !== 'done' ? ctx.progress[r.id]?.failure_reason || null : null;
  if (failure && !r.blockedBy.length && !alerts.length) alerts.push({ level: 'warn', short: A.stopped, text: failure });

  const commitsFrom = r.status === 'done' || !(r.claimBranch || r.branch)
    ? git('log', ctx.intRef, '-F', `--grep=(${r.id})`, '--format=%h|%aI|%an|%s', '-n', '60')
    : (() => {
      const ref = [r.claimBranch && `origin/${r.claimBranch}`, r.claimBranch, r.branch, r.branch && `origin/${r.branch}`].filter(Boolean).find(x => git('rev-parse', '--verify', '-q', x) !== null);
      return ref ? git('log', `${ctx.intRef}..${ref}`, '--no-merges', '--format=%h|%aI|%an|%s', '-n', '60') : '';
    })();
  const commits = (commitsFrom || '').split('\n').filter(Boolean).map(l => {
    const [sha, date, author, ...rest] = l.split('|');
    return { sha, date, author, subject: rest.join('|') };
  });

  const adrIds = [...new Set([...(specMd + planMd).matchAll(/ADR-(\d{3,4})/g)].map(m => m[1]))];
  const adrs = adrIds.map(n => ctx.adrFiles.find(f => path.basename(f).startsWith(`ADR-${n}`))).filter(Boolean)
    .map(f => ({ name: path.basename(f), url: repo ? `${repo}/blob/${encodeURI(integration)}/${f}` : hrefTo(outDir, path.join(root, f)) }));
  const decisions = decisionFiles.map(f => ({ f, d: decisionsOf(r.id, read(f)) })).filter(x => x.d)
    .map(({ f, d }) => ({ name: path.basename(f), url: repo ? `${repo}/blob/${encodeURI(integration)}/${f}` : hrefTo(outDir, path.join(root, f)), ...d }));

  // Usage: what was recorded in the repository (one entry per person), with this machine's
  // transcripts replacing this person's entry (they are the most recent).
  const usageFile = top.find(x => x.endsWith('/usage.json'));
  let people = {};
  try { people = usageFile ? JSON.parse(src.text(usageFile) || '{}').people || {} : {}; } catch { people = {}; }
  const recorded = Object.keys(people);
  if (ctx.usage[r.id]) people = { ...people, [ctx.person]: entryOf(ctx.usage[r.id]) };
  const usage = usageView(people);
  if (usage) usage.source = ctx.usage[r.id] ? (recorded.filter(p => p !== ctx.person).length ? 'both' : 'local') : 'recorded';

  const pr = r.mergedPr || ctx.prs[r.claimBranch] || ctx.prs[r.branch] || null;
  const nextCmd = /^\/[\w-]+(?:\s+F\w+)?/.exec(r.next || '')?.[0] || null;
  const f = ctx.progress[r.id] || {};
  return {
    id: r.id, name: r.name, wave: r.wave, status: r.status, col, stage, stageIdx, stageText, reason,
    who: r.who, issueUrl: r.url, lane: r.lane, laneReason: f.lane_reason || null, cycles: f.cycles || 0, cycle,
    deps: r.depends_on, blockedBy: r.blockedBy || [], frees: s.features.filter(x => x.depends_on.includes(r.id)).map(x => x.id),
    branch: r.claimBranch || r.branch, pr, started: f.started_at || null, updated: f.updated_at || null, completed: f.completed_at || null,
    doneAt: r.doneAt || null, doneBy: r.doneBy || null, buildMs: r.buildMs || null, lastTs: r.lastTs || null, size: r.size || null,
    now: row.now, failure, alerts, nextCmd, nextText: reason,
    questions: s.openQuestions.filter(q => q.affects.split(/[,\s]+/).includes(r.id)),
    overview: spec.overview, prd: clip(prdSections(r.id, prd)) || null,
    specMd: clip(specMd), planMd: clip(planMd), journalMd: clip(journalMd),
    humanMd: humanChecks[0] ? clip(src.text(humanChecks[0].path)) : '', evalMd: evals[0] ? clip(src.text(evals[0].path)) : '',
    docs: {
      spec: entry(specPath), plan: entry(planPath), contract: entry(contractPath), journal: entry(journalPath),
      rules: spec.rules, sItems: spec.sItems, phases: countPhases(planMd), criteria: countCriteria(contractMd),
      evals, reviews, humanChecks, shots,
      files: src.files.filter(f => !/\.(png|jpe?g|webp|gif)$/i.test(f)).sort().map(entry),
    },
    debt: debtFor(r.id, debtText), decisions, adrs, commits, usage, steps: stepRows(journalMd),
  };
}

/** Open pull requests and merged ones by head branch ({} without gh). */
function pulls() {
  const out = {};
  for (const state of ['open', 'merged']) {
    let res = [];
    try {
      res = JSON.parse(execFileSync('gh', ['pr', 'list', '--state', state, '--limit', '200', '--json', 'number,headRefName'],
        { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 20000, windowsHide: true }));
    } catch { /* no gh, offline or not GitHub */ }
    for (const p of res) out[p.headRefName] ??= p.number;
  }
  return out;
}

export const WORDS_KANBAN = {
  en: {
    kanban: 'Project panel', generated: 'Generated', branch: 'branch', refresh: 'run /kanban again to refresh', search: 'Search (/)', byWave: 'By wave', oneBoard: 'One board',
    who: 'Who', you: 'you', wave: 'Wave', lane: 'Lane', dependsOn: 'depends on', frees: 'frees', showDeps: 'Dependencies on hover', depOf: 'needed', freedBy: 'freed', empty: 'nothing here', noMatch: 'No feature matches the filters.',
    expand: 'expand', collapse: 'collapse', waitsFor: 'waits for', cycle: 'cycle', light: 'light', days: 'days', nothing: 'Nothing yet.',
    tabs: { overview: 'Overview', prd: 'PRD', spec: 'Spec', plan: 'Plan', journal: 'Journal', quality: 'Quality', tokens: 'Tokens', debt: 'Debt & decisions', commits: 'Commits', files: 'Files' },
    waitsWhy: 'The build starts once these features are done; the spec, plan and contract stay on the branch.', stopped: 'Stopped', now: 'Now', questions: 'Open questions',
    k: { rules: 'rules', specItems: 'spec items', criteria: 'contract criteria', phases: 'plan phases', cycles: 'fix cycles', evals: 'evaluations', reviews: 'reviews', commits: 'commits', debt: 'debts left', size: 'PRD criteria' },
    issue: 'issue', pr: 'Pull request', status: 'Status', started: 'Started', updated: 'Updated', finished: 'Finished', buildTime: 'build', lastPush: 'Last commit', ago: 'for', next: 'Next step',
    copy: 'click to copy', copied: 'copied', documents: 'Documents', summary: 'Summary', noSpec: 'No spec yet.', noPlan: 'No plan yet.', noJournal: 'No journal yet (it starts with the build).',
    humanChecks: 'Human checks', evals: 'Evaluations', reviews: 'Code reviews', screenshots: 'Screenshots of the latest evaluation', lastHumanCheck: 'Latest human check', lastEval: 'Latest evaluation',
    debtFrom: 'Debt this feature left', debtFor: 'Debt scheduled for this feature', when: 'When', decisions: 'Technical decisions',
    failed: 'failed', failedLong: 'The last cycle failed: see the journal.', mergeBlocked: 'merge blocked', mergeBlockedLong: 'Merging the integration branch hit a conflict that needs a decision.',
    thirdCycle: '3rd cycle', thirdCycleLong: 'Third fix cycle or more: worth a look.', noPush: 'no push', noPushLong: h => `No commit on its branch for ${h} h.`,
    footer: 'Read-only. Data from docs/prd_progress.json, docs/PRD.md, the feature folders and git; the same status as /status.',
    columns: { waiting: 'Waiting', ready: 'Can start', spec: 'Spec', build: 'Building', check: 'Human check', done: 'Done' },
    nav: { summary: 'Summary', board: 'Board', table: 'Features', tokens: 'Tokens', decisions: 'Decisions', debt: 'Debt', timeline: 'Timeline' },
    s: { done: 'done', inProgress: 'in progress', waiting: 'waiting', canStart: 'can start', avgBuild: 'average build', avgCycles: 'fix cycles per feature', openDebt: 'open debts',
      decisionsN: 'technical decisions', adrsN: 'ADRs', tokens: 'tokens', output: 'tokens written', activeH: 'hours of AI work', perWave: 'Progress by wave', perPerson: 'By person',
      recent: 'Recent activity', attention: 'Needs attention', nextUp: 'Can start now', waitingWhy: 'Waiting', noneAttention: 'Nothing needs attention.', person: 'Person', active: 'active' },
    t: { id: 'ID', name: 'Feature', column: 'Column', start: 'Start', end: 'End', build: 'Build', cycles: 'Cycles', criteria: 'Criteria', rules: 'Rules', commits: 'Commits', debts: 'Debts', tokens: 'Tokens', active: 'AI min' },
    roles: { orchestrator: 'orchestrator', developer: 'developer', tester: 'tester', evaluator: 'evaluator', reviewer: 'reviewer', fixer: 'fixer', other: 'others' },
    u: { total: 'tokens in all', output: 'written by the model', cacheRead: 'read from cache', fresh: 'new context', minutes: 'minutes of AI work', sessions: 'sessions', messages: 'model calls',
      byFeature: 'Tokens by feature and role', byRole: 'By role', models: 'Models', people: 'Who recorded', withData: 'features with data', share: 'share',
      source: { recorded: 'recorded in the repository', local: 'from this machine', both: 'recorded + this machine' },
      note: 'Summed from what each person recorded when closing a feature (usage.json) and from the Claude Code transcripts on this machine. Work done on another machine and not recorded is not here. Most tokens are cache reads, which cost far less than new tokens.',
      none: 'No token data for this feature: it is recorded when the feature closes (/close-feature), or read from this machine if it ran here.', steps: 'Journal steps', step: 'Step', role: 'Role', time: 'Time' },
    debtPage: { open: 'Open', all: 'All', date: 'Date', origin: 'Origin', item: 'Item', why: 'Why accepted', when: 'When to pay', status: 'Status' },
    decPage: { scope: 'Scope', features: 'Features', none: 'No decisions recorded yet.' },
    today: 'today',
    m: { finished: 'All features done', early: 'Rhythm: not enough deliveries yet', stopped: 'Stopped', slowing: 'Slowing down', speeding: 'Speeding up', steady: 'Steady rhythm', atRisk: 'At risk',
      left: 'features left', perDay: 'features/day', last7: 'in the last 7 days', before: 'before', eta: 'at this rhythm, done around', etaLong: 'forecast end (at this rhythm)', deadline: 'deadline', stuck: 'waiting',
      burnup: 'Deliveries over time', delivered: 'done', projection: 'projection at the current rhythm', projected: 'projection', total: 'total',
      etaNote: 'The forecast divides what is left by the rhythm of the last 7 days: an estimate, it does not know the size of each feature.', noEta: 'No forecast yet: it needs at least 3 deliveries and one in the last 7 days.',
      pathNote: 'The longest chain still to do has {n} features in a row, each waiting for the one before.',
      humanCheck: 'waiting for the human check', startedWaits: 'started, waiting for', unblock: 'What unblocks the most', unblockWhy: 'first of the longest chain: {n} features wait behind it',
      path: 'Critical path: the longest chain still to do', deliveries: 'Recent deliveries', risks: 'Risks', noRisks: 'No open question and no debt scheduled for the features left.', debtFor: 'debt scheduled',
      withThem: 'with them now', yourMove: 'their move', more: 'more in the Debt page' },
  },
  pt: {
    kanban: 'Painel do projeto', generated: 'Gerado em', branch: 'branch', refresh: 'rode /kanban de novo para atualizar', search: 'Buscar (/)', byWave: 'Por onda', oneBoard: 'Quadro único',
    who: 'Quem', you: 'você', wave: 'Onda', lane: 'Faixa', dependsOn: 'depende de', frees: 'libera', showDeps: 'Dependências ao passar o mouse', depOf: 'precisa', freedBy: 'libera', empty: 'nada aqui', noMatch: 'Nenhuma feature com esses filtros.',
    expand: 'expandir', collapse: 'recolher', waitsFor: 'espera', cycle: 'ciclo', light: 'leve', days: 'dias', nothing: 'Nada ainda.',
    tabs: { overview: 'Visão geral', prd: 'PRD', spec: 'Spec', plan: 'Plano', journal: 'Diário', quality: 'Qualidade', tokens: 'Tokens', debt: 'Dívidas e decisões', commits: 'Commits', files: 'Arquivos' },
    waitsWhy: 'A construção começa quando essas features estiverem concluídas; spec, plano e contrato ficam na branch.', stopped: 'Parada', now: 'Agora', questions: 'Perguntas abertas',
    k: { rules: 'regras', specItems: 'itens da spec', criteria: 'critérios do contrato', phases: 'fases do plano', cycles: 'ciclos de correção', evals: 'avaliações', reviews: 'revisões', commits: 'commits', debt: 'dívidas deixadas', size: 'critérios do PRD' },
    issue: 'issue', pr: 'Pull request', status: 'Situação', started: 'Início', updated: 'Atualizada', finished: 'Concluída', buildTime: 'construção', lastPush: 'Último commit', ago: 'há', next: 'Próximo passo',
    copy: 'clique para copiar', copied: 'copiado', documents: 'Documentos', summary: 'Resumo', noSpec: 'Ainda sem spec.', noPlan: 'Ainda sem plano.', noJournal: 'Ainda sem diário (ele começa na construção).',
    humanChecks: 'Checagens humanas', evals: 'Avaliações', reviews: 'Revisões de código', screenshots: 'Capturas da última avaliação', lastHumanCheck: 'Última checagem humana', lastEval: 'Última avaliação',
    debtFrom: 'Dívida que esta feature deixou', debtFor: 'Dívida agendada para esta feature', when: 'Quando', decisions: 'Decisões técnicas',
    failed: 'falhou', failedLong: 'O último ciclo falhou: veja o diário.', mergeBlocked: 'merge bloqueado', mergeBlockedLong: 'O merge da branch de integração deu conflito e precisa de decisão.',
    thirdCycle: '3º ciclo', thirdCycleLong: 'Terceiro ciclo de correção ou mais: vale olhar.', noPush: 'sem push', noPushLong: h => `Nenhum commit na branch há ${h} h.`,
    footer: 'Só leitura. Dados de docs/prd_progress.json, docs/PRD.md, das pastas das features e do git; a mesma situação do /status.',
    columns: { waiting: 'Esperando', ready: 'Pode começar', spec: 'Spec', build: 'Construindo', check: 'Checagem humana', done: 'Concluída' },
    nav: { summary: 'Resumo', board: 'Quadro', table: 'Features', tokens: 'Tokens', decisions: 'Decisões', debt: 'Dívidas', timeline: 'Linha do tempo' },
    s: { done: 'concluídas', inProgress: 'em andamento', waiting: 'esperando', canStart: 'podem começar', avgBuild: 'construção média', avgCycles: 'ciclos de correção por feature', openDebt: 'dívidas abertas',
      decisionsN: 'decisões técnicas', adrsN: 'ADRs', tokens: 'tokens', output: 'tokens escritos', activeH: 'horas de trabalho da IA', perWave: 'Progresso por onda', perPerson: 'Por pessoa',
      recent: 'Atividade recente', attention: 'Pede atenção', nextUp: 'Podem começar agora', waitingWhy: 'Esperando', noneAttention: 'Nada pedindo atenção.', person: 'Pessoa', active: 'em andamento' },
    t: { id: 'ID', name: 'Feature', column: 'Coluna', start: 'Início', end: 'Fim', build: 'Construção', cycles: 'Ciclos', criteria: 'Critérios', rules: 'Regras', commits: 'Commits', debts: 'Dívidas', tokens: 'Tokens', active: 'Min IA' },
    roles: { orchestrator: 'orquestrador', developer: 'developer', tester: 'tester', evaluator: 'avaliador', reviewer: 'revisor', fixer: 'fixer', other: 'outros' },
    u: { total: 'tokens ao todo', output: 'escritos pelo modelo', cacheRead: 'lidos do cache', fresh: 'contexto novo', minutes: 'minutos de trabalho da IA', sessions: 'sessões', messages: 'chamadas ao modelo',
      byFeature: 'Tokens por feature e papel', byRole: 'Por papel', models: 'Modelos', people: 'Quem registrou', withData: 'features com dados', share: 'parte',
      source: { recorded: 'registrado no repositório', local: 'desta máquina', both: 'registrado + desta máquina' },
      note: 'Soma do que cada pessoa registrou ao fechar a feature (usage.json) e dos históricos do Claude Code desta máquina. Trabalho feito em outra máquina e não registrado não aparece. A maior parte dos tokens é leitura de cache, que custa bem menos que token novo.',
      none: 'Sem dados de tokens para esta feature: eles são registrados no fechamento (/close-feature), ou lidos desta máquina se ela rodou aqui.', steps: 'Etapas do diário', step: 'Etapa', role: 'Papel', time: 'Tempo' },
    debtPage: { open: 'Abertas', all: 'Todas', date: 'Data', origin: 'Origem', item: 'Item', why: 'Por que foi aceita', when: 'Quando pagar', status: 'Status' },
    decPage: { scope: 'Escopo', features: 'Features', none: 'Nenhuma decisão registrada ainda.' },
    today: 'hoje',
    m: { finished: 'Todas as features concluídas', early: 'Ritmo: ainda sem entregas suficientes', stopped: 'Parado', slowing: 'Desacelerando', speeding: 'Acelerando', steady: 'Ritmo estável', atRisk: 'Em risco',
      left: 'features faltando', perDay: 'features/dia', last7: 'nos últimos 7 dias', before: 'antes', eta: 'no ritmo atual, termina por volta de', etaLong: 'previsão de término (no ritmo atual)', deadline: 'prazo', stuck: 'esperando',
      burnup: 'Entregas ao longo do tempo', delivered: 'concluídas', projection: 'projeção no ritmo atual', projected: 'projeção', total: 'total',
      etaNote: 'A previsão divide o que falta pelo ritmo dos últimos 7 dias: é uma estimativa, não sabe o tamanho de cada feature.', noEta: 'Ainda sem previsão: precisa de pelo menos 3 entregas e de uma nos últimos 7 dias.',
      pathNote: 'A maior sequência que falta tem {n} features em fila, cada uma esperando a anterior.',
      humanCheck: 'esperando a checagem humana', startedWaits: 'começou e espera', unblock: 'O que mais destrava', unblockWhy: 'primeira da maior sequência: {n} features esperam atrás dela',
      path: 'Caminho crítico: a maior sequência que falta', deliveries: 'Entregas recentes', risks: 'Riscos', noRisks: 'Nenhuma pergunta aberta e nenhuma dívida agendada para as features que faltam.', debtFor: 'dívida agendada',
      withThem: 'com a pessoa agora', yourMove: 'vez dela', more: 'na aba Dívidas' },
  },
};

/** The page: the template with the data inside (escaped so no text can close the script tag). */
export function renderPage(data, template) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return template.replace('__LANG__', esc(data.lang)).replace('__TITLE__', () => esc(`${data.words?.kanban || 'Kanban'} · ${data.title}`)).replace('__DATA__', () => json);
}

/** Reads the project and builds the board's data. */
export function buildData(outFile) {
  const s = collect();
  if (s.stage !== 'features') throw new Error(s.stage === 'start' ? 'No docs/prd_progress.json yet: run /start-project first.' : 'This project follows docs/plan.md (short path): /status shows it.');
  const lang = s.lang === 'pt' ? 'pt' : 'en';
  const T = TEXT[lang];
  const W = { ...WORDS_KANBAN[lang], steps: WORDS[lang].steps };
  const progressJson = JSON.parse(read('docs/prd_progress.json'));
  const integration = progressJson.integration_branch || 'develop';
  const intRef = git('rev-parse', '--verify', '-q', `origin/${integration}`) !== null ? `origin/${integration}` : integration;
  const repo = githubBase(git('remote', 'get-url', 'origin'));
  const list = dir => { try { return fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.md')).map(f => `${dir}/${f}`); } catch { return []; } };
  const ctx = {
    integration, intRef, repo, outDir: path.dirname(outFile), prd: read('docs/PRD.md'), debtText: read('docs/tech-debt.md') || '',
    decisionFiles: list('docs/decisions'), adrFiles: list('docs/adrs'), T, W, lang, progress: progressJson.features || {}, prs: repo ? pulls() : {},
    person: git('config', 'user.name') || 'me', usage: {},
  };
  const extra = {};
  for (const [id, f] of Object.entries(ctx.progress)) if (f.branch) extra[f.branch] = id;
  for (const r of s.features) if (r.claimBranch) extra[r.claimBranch] = r.id;
  try { ctx.usage = scanUsage(transcriptDirs(projectRoots(root, git)), s.features.map(r => r.id), extra); } catch { ctx.usage = {}; }
  const docUrl = f => repo ? `${repo}/blob/${encodeURI(integration)}/${f}` : hrefTo(ctx.outDir, path.join(root, f));
  const decisions = ctx.decisionFiles.map(f => {
    const text = read(f) || '';
    const fm = frontMatter(text);
    return { name: path.basename(f), url: docUrl(f), title: fm.heading.replace(/^(technical decisions|decisões técnicas)\s*[:—-]\s*/i, ''), status: fm.status || '', date: fm.date || '', scope: fm.scope || '', features: fm.featureList,
      tds: [...text.matchAll(/^##\s+(TD-\d+)[:.]?\s*(.*)$/gm)].map(m => ({ id: m[1], title: m[2].trim() })) };
  });
  const adrs = ctx.adrFiles.filter(f => /^ADR-\d/i.test(path.basename(f))).map(f => {
    const fm = frontMatter(read(f) || '');
    return { name: path.basename(f), url: docUrl(f), id: fm.id || path.basename(f).slice(0, 8), title: fm.title || fm.heading, status: fm.status || '', date: fm.date || '', features: fm.featureList };
  });
  const names = {};
  for (const r of s.features) if (r.who) names[r.who] = r.whoName || r.who;
  const features = s.features.map(r => featureData(s, r, ctx));
  return {
    lang, key: path.basename(root), title: s.title || path.basename(root), generatedAt: new Date().toISOString(), branch: s.branch || null,
    me: s.me || null, names, repo, words: W,
    columns: COLUMN_KEYS.map(key => ({ key, label: W.columns[key] })),
    features, deadline: progressJson.deadline || null, debt: allDebt(ctx.debtText), decisions, adrs, person: ctx.person,
  };
}

function openInBrowser(file) {
  const opts = { detached: true, stdio: 'ignore', windowsHide: true };
  try {
    if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '""', `"${file}"`], { ...opts, windowsVerbatimArguments: true }).unref();
    else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [file], opts).unref();
    return true;
  } catch { return false; }
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  const args = process.argv.slice(2);
  const outArg = args.find(a => a.startsWith('--out='))?.slice(6);
  const out = path.resolve(root, outArg || path.join('docs', 'kanban.html'));
  try {
    const data = buildData(out);
    const template = fs.readFileSync(new URL('./board.html', import.meta.url), 'utf8');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, renderPage(data, template));
    const by = Object.fromEntries(COLUMN_KEYS.map(k => [k, data.features.filter(f => f.col === k).length]));
    const W = data.words;
    console.log(`${out}`);
    console.log(COLUMN_KEYS.map(k => `${W.columns[k]} ${by[k]}`).join(' · '));
    if (!args.includes('--no-open')) console.log(openInBrowser(out) ? (data.lang === 'pt' ? 'Aberto no navegador.' : 'Opened in the browser.') : (data.lang === 'pt' ? 'Abra o arquivo no navegador.' : 'Open the file in a browser.'));
  } catch (e) { console.error(e.message); process.exit(1); }
}
