#!/usr/bin/env node
// Files where parallel features collide: the files other open feature branches are changing,
// and the shared lists (router, menu, permissions...) that many features have changed. From git; no model.
// Usage: node .claude/skills/spec-writer/scripts/shared-files.mjs <integration> [F<ID>] [--plan=<plan.md>]
// --plan: only the files the plan names. Exit codes: 0 = listed (or nothing to list), 3 = no git.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { canon } from '../../feature/scripts/team.mjs';

export const MIN_FEATURES = 3;
const IGNORE = /^(docs\/|\.claude\/|stack\/)|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|uv\.lock|poetry\.lock|AGENTS\.md|CLAUDE\.md)$|(^|\/)migrations?\//;
const SCOPE = /^\w+\((F\d+[a-z]?)\)/i;

/** Commits from "git log --format=%x01%s --name-only": [{ subject, files }]. */
export function parseLog(text) {
  return String(text).replace(/\r\n/g, '\n').split('\u0001').slice(1).map(c => {
    const [subject, ...files] = c.split('\n');
    return { subject, files: files.map(f => f.trim()).filter(Boolean) };
  });
}

/** Files changed by commits of at least half the features (and at least MIN_FEATURES): the shared lists. [{ file, features }] */
export function sharedLists(commits, max = 15) {
  const by = new Map(), all = new Set();
  for (const c of commits) {
    let id = SCOPE.exec(c.subject)?.[1];
    if (id) id = canon(id);
    if (!id) continue;
    all.add(id);
    for (const f of c.files) if (!IGNORE.test(f)) (by.get(f) || by.set(f, new Set()).get(f)).add(id);
  }
  const min = Math.max(MIN_FEATURES, Math.ceil(all.size / 2));
  return [...by].filter(([, s]) => s.size >= min).map(([file, s]) => ({ file, features: [...s].sort() }))
    .sort((a, b) => b.features.length - a.features.length || a.file.localeCompare(b.file)).slice(0, max);
}

/** open: [{ feature, branch, files }] of the other open branches. Files each one changes: [{ file, by: [feature] }] */
export function openOverlap(open) {
  const by = new Map();
  for (const b of open) for (const f of b.files) if (!IGNORE.test(f)) (by.get(f) || by.set(f, []).get(f)).push(b.feature);
  return [...by].map(([file, features]) => ({ file, by: features.sort() })).sort((a, b) => a.file.localeCompare(b.file));
}

/** The paths a plan names (in backticks), so the list keeps only what this feature will touch. */
export const planPaths = text => new Set([...String(text).matchAll(/`([\w.@/-]+\/[\w.@-]+\.\w+)`/g)].map(m => m[1].replace(/^\.\//, '')));

export function report({ lists, open, plan }) {
  const keep = plan ? x => plan.has(x.file) : () => true;
  const L = lists.filter(keep), O = open.filter(keep);
  const out = [];
  if (O.length) out.push('Also being changed on another open branch (merge conflicts likely: add your lines, do not reorder or reformat):', ...O.map(x => `- ${x.file}: ${x.by.join(', ')}`));
  if (L.length) out.push(`${out.length ? '\n' : ''}Shared lists (changed by half the features or more): add one line per feature in name order, or register from the feature's own module:`, ...L.map(x => `- ${x.file}: ${x.features.join(', ')}`));
  return out.length ? out.join('\n') : `No shared file${plan ? ' in the plan' : ''}: no other open branch changes the same files.`;
}

const isMain = Boolean(process.argv[1]) && import.meta.url.toLowerCase() === pathToFileURL(process.argv[1]).href.toLowerCase();
if (isMain) {
  const args = process.argv.slice(2);
  const [integration = 'main', self] = args.filter(a => !a.startsWith('--'));
  const planFile = args.find(a => a.startsWith('--plan='))?.slice(7);
  const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  try {
    const base = git('rev-parse', '--verify', '-q', `origin/${integration}`) ? `origin/${integration}` : integration;
    const lists = sharedLists(parseLog(git('log', base, '--no-merges', '-n', '3000', '--format=%x01%s', '--name-only')));
    const branches = git('for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin').split('\n').map(s => s.trim())
      .filter(b => /^origin\/f\d+[a-z]?-/i.test(b));
    const open = [];
    for (const branch of branches) {
      const feature = canon(/^origin\/(f\d+[a-z]?)-/i.exec(branch)[1]);
      if (self && feature === canon(self)) continue;
      const files = git('diff', '--name-only', `${base}...${branch}`).split('\n').map(s => s.trim()).filter(Boolean);
      if (files.length) open.push({ feature, branch, files });
    }
    const plan = planFile ? planPaths(fs.readFileSync(planFile, 'utf8')) : null;
    console.log(report({ lists, open: openOverlap(open), plan }));
  } catch (e) {
    console.log(`could not read git: ${String(e.message).split('\n')[0]}`);
    process.exit(3);
  }
}
