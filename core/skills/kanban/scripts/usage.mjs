#!/usr/bin/env node
// ai-dev-kit — token usage of a feature, from the Claude Code transcripts on this machine.
//
// Usage (from the project folder):
//   node .claude/skills/kanban/scripts/usage.mjs            every feature found, as a table
//   node .claude/skills/kanban/scripts/usage.mjs F08        one feature
//   node .claude/skills/kanban/scripts/usage.mjs F08 --write  record it in docs/F08-*/usage.json (/close-feature)
//
// Claude Code keeps one transcript per session under ~/.claude/projects/<folder>/, sub-agents
// included, and every assistant message carries its token usage and the git branch it ran on.
// A message belongs to a feature when its branch is the feature's (f08-..., or the branch
// recorded in prd_progress.json). The role is "orchestrator" for the main session and the
// sub-agent's type (tester, developer, evaluator, reviewer, fixer...) for the others.
// Only this machine's work is seen: usage.json keeps one entry per person, so each person
// who closes or works on a feature adds theirs and the board sums them.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const IDLE_MS = 5 * 60_000; // a gap longer than this between two messages is not active time

/** The folder name Claude Code gives a working directory under ~/.claude/projects. */
export const encodeDir = p => p.replace(/[^a-zA-Z0-9]/g, '-');

/**
 * Transcript folders of this project: those of each folder in `roots` (the working tree, the
 * main worktree and the other worktrees) and of the worktrees named after them (<root>-f05b...).
 */
export function transcriptDirs(roots, home = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')) {
  const base = path.join(home, 'projects');
  const mine = [...new Set([].concat(roots).filter(Boolean).map(r => encodeDir(path.resolve(r)).toLowerCase()))];
  try {
    return fs.readdirSync(base, { withFileTypes: true })
      .filter(e => e.isDirectory() && mine.some(m => e.name.toLowerCase().startsWith(m)))
      .map(e => path.join(base, e.name));
  } catch { return []; }
}

/** This working tree, the repository's main worktree and every other worktree, from git. */
export function projectRoots(root, git) {
  const list = (git('worktree', 'list', '--porcelain') || '').split('\n').filter(l => l.startsWith('worktree ')).map(l => l.slice(9).trim());
  return [root, ...list];
}

/** The feature a branch belongs to, or null. `extra` maps exact branch names to IDs. */
export function featureOfBranch(branch, ids, extra = {}) {
  if (!branch) return null;
  if (extra[branch]) return extra[branch];
  const b = branch.toLowerCase().replace(/^.*\//, '');
  // Longest ID first, so f05b-... is F05b and not F05.
  return [...ids].sort((a, c) => c.length - a.length).find(id => b === id.toLowerCase() || b.startsWith(`${id.toLowerCase()}-`)) || null;
}

const empty = () => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, messages: 0 });
const add = (o, u) => {
  o.input += u.input_tokens || 0; o.output += u.output_tokens || 0;
  o.cacheRead += u.cache_read_input_tokens || 0; o.cacheWrite += u.cache_creation_input_tokens || 0; o.messages++;
};
export const totalOf = o => (o.input || 0) + (o.output || 0) + (o.cacheRead || 0) + (o.cacheWrite || 0);

function jsonlFiles(dir) {
  const out = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.jsonl')) out.push(p); } };
  try { walk(dir); } catch { /* gone */ }
  return out;
}

/** The sub-agent type of a transcript, from its .meta.json (null for the main session). */
function roleOf(file) {
  if (!/[\\/]subagents[\\/]/.test(file)) return 'orchestrator';
  try { return JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8')).agentType || 'other'; } catch { return 'other'; }
}

/**
 * Usage per feature from the transcripts in `dirs`:
 * { F08: { roles: { orchestrator: {...}, tester: {...} }, models: { 'claude-...': tokens }, first, last, activeMs, sessions } }
 */
export function scanUsage(dirs, ids, extra = {}) {
  const out = {};
  const seen = new Set();
  const times = {}; // feature -> timestamps, for active time
  for (const dir of dirs) for (const file of jsonlFiles(dir)) {
    const role = roleOf(file);
    let branch = null;
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    for (const line of text.split('\n')) {
      if (!line || !line.includes('"usage"') && !line.includes('"gitBranch"')) continue;
      let j;
      try { j = JSON.parse(line); } catch { continue; }
      if (j.gitBranch) branch = j.gitBranch;
      const u = j.message?.usage;
      if (j.type !== 'assistant' || !u) continue;
      const key = j.message.id || j.uuid;
      if (seen.has(key)) continue; // one API message is written once per content block
      seen.add(key);
      const id = featureOfBranch(branch, ids, extra);
      if (!id) continue;
      const f = out[id] ??= { roles: {}, models: {}, first: null, last: null, activeMs: 0, sessions: new Set() };
      add(f.roles[role] ??= empty(), u);
      const model = j.message.model || 'unknown';
      if (model !== '<synthetic>') f.models[model] = (f.models[model] || 0) + totalOf({ input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens, cacheWrite: u.cache_creation_input_tokens });
      if (j.sessionId) f.sessions.add(j.sessionId);
      if (j.timestamp) {
        (times[id] ??= []).push(Date.parse(j.timestamp));
        if (!f.first || j.timestamp < f.first) f.first = j.timestamp;
        if (!f.last || j.timestamp > f.last) f.last = j.timestamp;
      }
    }
  }
  for (const [id, ts] of Object.entries(times)) {
    ts.sort((a, b) => a - b);
    let active = 0;
    for (let i = 1; i < ts.length; i++) { const gap = ts[i] - ts[i - 1]; if (gap > 0 && gap <= IDLE_MS) active += gap; }
    out[id].activeMs = active;
  }
  for (const f of Object.values(out)) f.sessions = f.sessions.size;
  return out;
}

/** One person's entry, as usage.json keeps it. */
export const entryOf = (u, now = new Date()) => ({
  recorded: now.toISOString(), first: u.first, last: u.last, activeMinutes: Math.round(u.activeMs / 60_000), sessions: u.sessions,
  roles: u.roles, models: u.models,
});

/** usage.json with this person's entry replaced (the others' kept). */
export function mergeUsage(existing, id, person, entry) {
  const base = existing && typeof existing === 'object' ? existing : {};
  return { feature: id, people: { ...(base.people || {}), [person]: entry } };
}

/** Sum of the people in a usage.json: roles, models, active time, sessions, and who. */
export function sumPeople(people) {
  const roles = {}, models = {};
  let activeMinutes = 0, sessions = 0, first = null, last = null;
  for (const e of Object.values(people || {})) {
    for (const [r, o] of Object.entries(e.roles || {})) { const t = roles[r] ??= empty(); for (const k of Object.keys(t)) t[k] += o[k] || 0; }
    for (const [m, n] of Object.entries(e.models || {})) models[m] = (models[m] || 0) + n;
    activeMinutes += e.activeMinutes || 0; sessions += e.sessions || 0;
    if (e.first && (!first || e.first < first)) first = e.first;
    if (e.last && (!last || e.last > last)) last = e.last;
  }
  return { roles, models, activeMinutes, sessions, first, last, people: Object.keys(people || {}) };
}

const fmt = n => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n);

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  const { root, read, git } = await import('../../status/scripts/status.mjs');
  const args = process.argv.slice(2);
  const want = args.find(a => /^F\w+$/i.test(a));
  const progress = JSON.parse(read('docs/prd_progress.json') || '{}').features || {};
  const ids = Object.keys(progress);
  const extra = {};
  for (const [id, f] of Object.entries(progress)) for (const b of [f.branch, f.claim_branch]) if (b) extra[b] = id;
  const usage = scanUsage(transcriptDirs(projectRoots(root, git)), ids, extra);
  if (args.includes('--write')) {
    const id = ids.find(x => x.toLowerCase() === (want || '').toLowerCase());
    if (!id) { console.error('usage: usage.mjs F<ID> --write'); process.exit(1); }
    const dir = fs.readdirSync(path.join(root, 'docs'), { withFileTypes: true }).find(e => e.isDirectory() && e.name.startsWith(`${id}-`));
    if (!dir) { console.error(`no docs/${id}-* folder`); process.exit(1); }
    if (!usage[id]) { console.log(`${id}: no transcript on this machine for its branch; nothing recorded.`); process.exit(0); }
    const person = git('config', 'user.name') || os.userInfo().username;
    const file = path.join(root, 'docs', dir.name, 'usage.json');
    let existing = null;
    try { existing = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first */ }
    fs.writeFileSync(file, `${JSON.stringify(mergeUsage(existing, id, person, entryOf(usage[id])), null, 2)}\n`);
    const t = Object.values(usage[id].roles).reduce((s, o) => s + totalOf(o), 0);
    console.log(`${path.relative(root, file)}: ${person} · ${fmt(t)} tokens · ${Math.round(usage[id].activeMs / 60_000)} min active`);
  } else {
    const list = Object.entries(usage).filter(([id]) => !want || id.toLowerCase() === want.toLowerCase());
    if (!list.length) console.log('No transcript on this machine for these features.');
    for (const [id, u] of list) {
      const t = Object.values(u.roles).reduce((s, o) => s + totalOf(o), 0);
      const out = Object.values(u.roles).reduce((s, o) => s + o.output, 0);
      console.log(`${id.padEnd(6)} ${fmt(t).padStart(7)} total · ${fmt(out).padStart(6)} output · ${String(Math.round(u.activeMs / 60_000)).padStart(4)} min · ${Object.entries(u.roles).map(([r, o]) => `${r} ${fmt(totalOf(o))}`).join(', ')}`);
    }
  }
}
