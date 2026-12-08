#!/usr/bin/env node
/**
 * Commit message check (git commit-msg hook) — ai-dev-kit
 *
 * Enforces the kit's commit format (see core/skills/_shared/commit-format.md):
 *
 *   <type>(<scope>)[!]: <subject>        header, ASCII, <= 72 chars, no final period
 *
 *   <body>                               optional, separated by a blank line
 *
 *   Agent-Role: developer                trailers in the last paragraph
 *   Assisted-by: Claude Code:<model>
 *
 * Rules:
 *   - type in TYPES; scope required and matching the configured pattern
 *     (default: F01..F999, "project" or "release").
 *   - Trailers must be known tokens (catches typos such as "Assited-by").
 *   - Commits made by an agent must carry Agent-Role and Assisted-by. An agent commit
 *     is detected by CLAUDE_CODE_SESSION_ID (set by Claude Code in the processes it
 *     spawns; CLAUDECODE is not used because IDE terminals set it for humans too) or
 *     by AI_DEV_KIT_AGENT=1.
 *   - Skipped: git's own "Merge ..." and "Revert ..." messages, fixup!/squash!/amend!.
 *
 * Optional project config: .claude/commit-format.json
 *   { "scopes": "^(F\\d{2,3}|project|release)$", "requireScope": true,
 *     "maxHeader": 72, "roles": ["..."], "extraTrailers": ["..."],
 *     "adopted": true }
 *
 * "adopted" (written by the installer in projects that started without the kit): the
 * project keeps its own commit style and people are not checked; only agent commits are,
 * and only for their two trailers.
 *
 * Usage: node commit-msg.js <path-to-COMMIT_EDITMSG>   (exit 1 = rejected)
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const TYPES = ['feat', 'fix', 'test', 'refactor', 'docs', 'chore', 'build', 'ci', 'perf', 'style', 'revert'];
const ROLES = ['analyst', 'architect', 'tester', 'developer', 'evaluator', 'reviewer', 'fixer', 'orchestrator', 'release'];
const TRAILERS = ['Agent-Role', 'Assisted-by', 'Finding', 'Ruling', 'Human-check', 'Refs',
  'BREAKING CHANGE', 'BREAKING-CHANGE', 'Signed-off-by', 'Co-authored-by'];
const DEFAULTS = { scopes: '^(F\\d{2,3}|project|release)$', requireScope: true, maxHeader: 72 };

const EXAMPLE = [
  'fix(F01): make login lockout counter atomic',
  '',
  'Concurrent failed logins could bypass the lockout limit.',
  '',
  'Finding: R-SEC-01',
  'Agent-Role: fixer',
  'Assisted-by: Claude Code:claude-opus-5-5',
].join('\n');

function loadConfig(root) {
  try {
    const raw = fs.readFileSync(path.join(root, '.claude', 'commit-format.json'), 'utf8');
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch { return { ...DEFAULTS }; }
}

function clean(message) {
  const lines = message.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  for (const l of lines) {
    if (/^# -+ >8 -+/.test(l)) break; // scissors line (git commit -v)
    if (l.startsWith('#')) continue;
    out.push(l.replace(/\s+$/, ''));
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  while (out.length && out[0] === '') out.shift();
  return out;
}

/** Trailers = last paragraph, when every line in it looks like "Token: value". */
function parseTrailers(lines) {
  let start = lines.length;
  while (start > 0 && lines[start - 1] !== '') start--;
  if (start === 0) return { trailers: [], hasBlock: false }; // the header paragraph is never trailers
  const block = lines.slice(start);
  const re = /^([A-Za-z][A-Za-z-]*|BREAKING CHANGE): (.+)$/;
  if (!block.length || !block.every(l => re.test(l) || /^\s+\S/.test(l))) return { trailers: [], hasBlock: false };
  return { trailers: block.filter(l => re.test(l)).map(l => { const m = re.exec(l); return { token: m[1], value: m[2] }; }), hasBlock: true };
}

function check(message, { env = process.env, root = process.cwd() } = {}) {
  const cfg = loadConfig(root);
  const lines = clean(message);
  if (!lines.length) return { ok: true, skipped: 'empty' }; // git aborts empty messages itself
  const header = lines[0];
  if (/^(Merge |Revert ")/.test(header) || /^(fixup|squash|amend)! /.test(header)) return { ok: true, skipped: 'git-generated' };

  const isAgent = Boolean(env.CLAUDE_CODE_SESSION_ID) || env.AI_DEV_KIT_AGENT === '1';
  const errors = [];
  if (cfg.adopted) {
    if (!isAgent) return { ok: true, skipped: 'adopted' };
    const { trailers } = parseTrailers(lines);
    for (const token of ['Agent-Role', 'Assisted-by']) {
      if (!trailers.some(t => t.token.toLowerCase() === token.toLowerCase())) errors.push(`agent commits need an "${token}" trailer`);
    }
    return { ok: errors.length === 0, errors };
  }
  const m = /^([a-z]+)(?:\(([^()\s]+)\))?(!)?: (.+)$/.exec(header);
  if (!m) {
    errors.push(`header "${header}" is not "<type>(<scope>): <subject>"`);
  } else {
    const [, type, scope, , subject] = m;
    if (!TYPES.includes(type)) errors.push(`type "${type}" is not one of: ${TYPES.join(', ')}`);
    if (!scope && cfg.requireScope) errors.push('scope is required, e.g. "feat(F01): ..." or "chore(project): ..."');
    if (scope && !new RegExp(cfg.scopes).test(scope)) errors.push(`scope "${scope}" does not match ${cfg.scopes}`);
    if (/\.$/.test(subject)) errors.push('subject must not end with a period');
  }
  if (header.length > cfg.maxHeader) errors.push(`header has ${header.length} characters (max ${cfg.maxHeader})`);
  if (/[^\x00-\x7F]/.test(header)) errors.push('header must be ASCII (commit messages are written in English)');
  if (lines.length > 1 && lines[1] !== '') errors.push('leave a blank line between the header and the body');

  const { trailers } = parseTrailers(lines);
  const known = [...TRAILERS, ...(cfg.extraTrailers || [])].map(t => t.toLowerCase());
  for (const t of trailers) {
    if (!known.includes(t.token.toLowerCase())) errors.push(`unknown trailer "${t.token}" (known: ${TRAILERS.join(', ')})`);
  }
  const get = token => trailers.find(t => t.token.toLowerCase() === token.toLowerCase());

  if (isAgent) {
    const role = get('Agent-Role');
    const roles = cfg.roles || ROLES;
    if (!role) errors.push('agent commits need an "Agent-Role: <role>" trailer');
    else if (!roles.includes(role.value.trim())) errors.push(`Agent-Role "${role.value}" is not one of: ${roles.join(', ')}`);
    if (!get('Assisted-by')) errors.push('agent commits need an "Assisted-by: <agent>:<model>" trailer');
  }
  return { ok: errors.length === 0, errors };
}

function repoRoot() {
  try { return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(); }
  catch { return process.cwd(); }
}

module.exports = { check, clean, parseTrailers };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error('usage: commit-msg.js <path-to-commit-message-file>'); process.exit(1); }
  const r = check(fs.readFileSync(file, 'utf8'), { root: repoRoot() });
  if (!r.ok) {
    console.error('Commit rejected (ai-dev-kit commit-msg):');
    for (const e of r.errors) console.error(`  - ${e}`);
    console.error('\nExpected format:\n\n' + EXAMPLE.replace(/^/gm, '  ') + '\n');
    process.exit(1);
  }
}
