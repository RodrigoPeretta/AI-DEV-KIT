#!/usr/bin/env node
// ai-dev-kit — next version and changelog section from Conventional Commits.
//
// Usage: node .claude/skills/release/scripts/release-notes.mjs [--from <ref>] [--to <ref>] [--json]
//   --from  last release (default: latest v* tag reachable from main, else the root)
//   --to    branch being released (default: integration branch from prd_progress.json, else HEAD)
//
// Reads the first-parent history of <to> since <from>: feature merges become "Features",
// other feat/fix/perf commits are listed by type. Deterministic: no model involved.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const HEADER = /^([a-z]+)(?:\(([^()\s]+)\))?(!)?: (.+)$/;

export function parseCommit(raw) {
  const [header, ...rest] = raw.split('\n');
  const m = HEADER.exec(header.trim());
  const body = rest.join('\n');
  const breaking = Boolean(m?.[3]) || /^BREAKING[ -]CHANGE: /m.test(body);
  return m ? { type: m[1], scope: m[2] || '', subject: m[4], breaking, header } : { type: 'other', scope: '', subject: header, breaking, header };
}

export function nextVersion(current, commits) {
  const [maj, min, pat] = (current || '0.0.0').replace(/^v/, '').split('.').map(Number);
  const relevant = commits.filter(c => !(c.type === 'chore' && c.scope === 'release'));
  if (!relevant.length) return null;
  if (!current) return '0.1.0';
  const breaking = relevant.some(c => c.breaking);
  const feat = relevant.some(c => c.type === 'feat');
  if (breaking) return maj === 0 ? `0.${min + 1}.0` : `${maj + 1}.0.0`;
  if (feat) return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

export function changelogSection(version, date, commits) {
  const features = commits.filter(c => c.isMerge && c.type === 'feat');
  const loose = commits.filter(c => !c.isMerge);
  const group = (type) => loose.filter(c => c.type === type);
  const line = c => `- ${c.scope ? `**${c.scope}**: ` : ''}${c.subject}`;
  const out = [`## v${version} (${date})`, ''];
  const breaking = commits.filter(c => c.breaking);
  if (breaking.length) out.push('### Breaking changes', ...breaking.map(line), '');
  if (features.length) out.push('### Features', ...features.map(line), '');
  for (const [type, title] of [['feat', 'Other improvements'], ['fix', 'Fixes'], ['perf', 'Performance']]) {
    const list = group(type);
    if (list.length) out.push(`### ${title}`, ...list.map(line), '');
  }
  return out.join('\n');
}

function git(...a) {
  return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function main() {
  const args = process.argv.slice(2);
  const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const root = git('rev-parse', '--show-toplevel');
  let integration = 'HEAD';
  try { integration = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'prd_progress.json'), 'utf8')).integration_branch || 'HEAD'; } catch {}
  const to = opt('--to') || integration;
  let from = opt('--from');
  if (!from) { try { from = git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*', 'main'); } catch { from = null; } }
  const range = from ? `${from}..${to}` : to;
  const SEP = '\x1e';
  const log = git('log', '--first-parent', `--format=%H %P%n%B${SEP}`, range);
  const commits = log.split(SEP).map(s => s.trim()).filter(Boolean).map(entry => {
    const [shaLine, ...msg] = entry.split('\n');
    const parents = shaLine.split(' ').slice(1);
    return { ...parseCommit(msg.join('\n')), sha: shaLine.split(' ')[0].slice(0, 7), isMerge: parents.length > 1 };
  });
  const version = nextVersion(from, commits);
  const date = new Date().toISOString().slice(0, 10);
  const result = { from, to, commits: commits.length, version, changelog: version ? changelogSection(version, date, commits) : null };
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else if (!version) console.log(`Nothing to release in ${range}.`);
  else console.log(`Next version: v${version} (from ${from || 'no previous release'}, ${commits.length} commits)\n\n${result.changelog}`);
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) main();
