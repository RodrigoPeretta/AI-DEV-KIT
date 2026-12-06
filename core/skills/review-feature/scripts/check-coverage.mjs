#!/usr/bin/env node
// ai-dev-kit — did the reviewers read the whole diff?
//
// Usage: node .claude/skills/review-feature/scripts/check-coverage.mjs
//          --base <sha> --head <sha> [--files a,b] <reviewer-json>...
//
// Each reviewer returns `reviewed: [{ "file": "...", "quote": "<a changed line>" }]`.
// A file counts as read when the quote is a line that the diff really added or removed
// in that file. Several JSON files are combined (reviewers that split the same diff).
// Deterministic: no model involved.
// Exit codes: 0 = everything read, 1 = something missing, 2 = wrong usage.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Nothing to review by hand: documents, lockfiles, generated files.
const SKIP = [
  /^docs\//, /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|packages\.lock\.json|uv\.lock|poetry\.lock)$/,
  /(^|\/)(generated|__snapshots__)\//, /\.(min\.js|snap|map)$/, /\.Designer\.cs$/, /ModelSnapshot\.cs$/,
];
const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Unified diff text → Map(file → Set of changed lines). Binary and rename-only files are left out. */
export function changedLines(diff) {
  const files = new Map();
  let oldFile = null, lines = null, inHunk = false;
  for (const raw of diff.split('\n')) {
    const l = raw.replace(/\r$/, '');
    if (l.startsWith('diff --git ')) { lines = null; oldFile = null; inHunk = false; continue; }
    if (!inHunk && l.startsWith('--- ')) { oldFile = l.slice(4).replace(/\t$/, ''); continue; }
    if (!inHunk && l.startsWith('+++ ')) {
      const p = l.slice(4).replace(/\t$/, '');
      const name = (p === '/dev/null' ? oldFile : p).replace(/^[ab]\//, '');
      if (!files.has(name)) files.set(name, new Set());
      lines = files.get(name);
      continue;
    }
    if (l.startsWith('@@')) { inHunk = true; continue; }
    if (inHunk && lines && (l[0] === '+' || l[0] === '-')) {
      const text = norm(l.slice(1));
      if (text) lines.add(text);
    }
  }
  for (const [name, set] of files) if (!set.size || SKIP.some(re => re.test(name))) files.delete(name);
  return files;
}

/** Returns { expected, missing: [file], wrong: [file] }. */
export function coverage(files, reviews, only = null) {
  const claims = new Map();
  for (const r of reviews) {
    for (const c of Array.isArray(r?.reviewed) ? r.reviewed : []) {
      const f = String(c?.file ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
      claims.set(f, [...(claims.get(f) || []), norm(c?.quote).replace(/^[+-] ?/, '')]);
    }
  }
  const expected = [...files.keys()].filter(f => !only || only.includes(f));
  const missing = [], wrong = [];
  for (const f of expected) {
    const quotes = claims.get(f);
    if (!quotes) { missing.push(f); continue; }
    const lines = [...files.get(f)];
    // A brace alone proves nothing, unless the file has no longer line to quote.
    const min = Math.min(12, Math.max(...lines.map(x => x.length)));
    const ok = quotes.some(q => q.length >= min && lines.some(x => x === q || norm(x.replace(/^[+-]/, '')) === q));
    if (!ok) wrong.push(f);
  }
  return { expected, missing, wrong };
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  const opt = { base: null, head: 'HEAD', files: null };
  const jsons = [];
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const m = /^--(base|head|files)$/.exec(argv[i]);
    if (m) opt[m[1]] = argv[++i]; else jsons.push(argv[i]);
  }
  const usage = msg => { console.error(`error: ${msg}`); process.exit(2); };
  if (!opt.base || !jsons.length) usage('need --base <sha> and at least one reviewer JSON file');
  const only = opt.files ? opt.files.split(',').map(f => f.trim()).filter(Boolean) : null;
  let reviews, diff;
  try { reviews = jsons.map(f => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''))); }
  catch (e) { usage(`cannot read a reviewer JSON: ${e.message}`); }
  try {
    diff = execFileSync('git', ['-c', 'core.quotePath=false', 'diff', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', `${opt.base}...${opt.head}`],
      { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) { usage(`git diff failed: ${String(e.stderr || e.message).trim()}`); }
  const files = changedLines(diff);
  const unknown = (only || []).filter(f => !files.has(f));
  if (unknown.length) usage(`--files not in the reviewable diff: ${unknown.join(', ')}`);
  const r = coverage(files, reviews, only);
  const bad = r.missing.length + r.wrong.length;
  console.log(`read ${r.expected.length - bad} of ${r.expected.length} changed files`);
  for (const f of r.missing) console.log(`NOT READ    ${f}`);
  for (const f of r.wrong) console.log(`BAD QUOTE   ${f}`);
  process.exit(bad ? 1 : 0);
}
