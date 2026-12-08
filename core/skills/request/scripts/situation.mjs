#!/usr/bin/env node
// ai-dev-kit — computes the situation of the project, so that nobody has to ask the user.
// Runs as a SessionStart hook (its output enters the context) and by hand. No model involved;
// never fails the session.
//
// Usage: node .claude/skills/request/scripts/situation.mjs [--json]

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const CODE = /\.(cs|fs|vb|[cm]?[jt]sx?|vue|svelte|py|java|kt|go|rb|php|rs|dart|swift|scala|c|cc|cpp|h|hpp|sql|pas|dpr|razor|cshtml|aspx)$/i;
const NOT_CODE = /(^|\/)(\.claude|node_modules|vendor|dist|build|bin|obj|\.next|\.git)\//;
const TEST = /(^|[\/_.-])(tests?|specs?|__tests__|e2e)([\/_.-]|$)|tests?\.cs$|test\.(java|kt)$/i;
const MAIN = ['main', 'master', 'develop', 'trunk'];

const run = (root, ...a) => {
  try { return execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).trim(); }
  catch { return null; }
};

function walk(root, dir = '', out = []) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const p = dir ? `${dir}/${e.name}` : e.name;
    if (NOT_CODE.test(`${p}/`) || out.length > 20000) continue;
    if (e.isDirectory()) walk(root, p, out); else out.push(p);
  }
  return out;
}

/** Files of the project (tracked or new, never ignored), without the kit's own. */
export function projectFiles(root) {
  const listed = run(root, 'ls-files', '-c', '-o', '--exclude-standard', '-z');
  const files = listed === null ? walk(root) : listed.split('\0').filter(Boolean);
  return files.filter(f => !NOT_CODE.test(f));
}
export const codeFiles = files => files.filter(f => CODE.test(f));

/** Distinct people in "name|email" lines: the same name or the same email is the same person. */
export function countPeople(lines) {
  const groups = [];
  for (const l of lines) {
    if (/\[bot\]/i.test(l) || !l.trim()) continue;
    const keys = l.toLowerCase().split('|').map(x => x.trim()).filter(Boolean);
    const hit = groups.filter(g => keys.some(k => g.has(k)));
    const merged = new Set(keys);
    for (const g of hit) { for (const k of g) merged.add(k); groups.splice(groups.indexOf(g), 1); }
    groups.push(merged);
  }
  return groups.length;
}

/** Documents that a project with code should have and this one does not. */
export function missingDocs(files, offered = {}) {
  const has = re => files.some(f => re.test(f));
  const found = {
    architecture: has(/(^|\/)(architecture|arquitetura|hld)[^/]*\.(md|adoc)$/i),
    rules: has(/(^|\/)(plan|prd|regras|rules|requirements|requisitos)[^/]*\.md$/i) || has(/(^|\/)(openspec|specs)\/.*\.md$/i),
    adr: has(/(^|\/)(adrs?|decisions|decisoes)\/.*\.md$/i),
    tests: files.some(f => TEST.test(f) && CODE.test(f)),
    debt: has(/(^|\/)(tech-debt|debt|divida)[^/]*\.md$/i),
  };
  return Object.keys(found).filter(k => !found[k] && !(k in offered));
}

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

export function situation(root) {
  const files = projectFiles(root);
  const code = codeFiles(files);
  const ext = {};
  for (const f of code) { const e = f.split('.').pop().toLowerCase(); ext[e] = (ext[e] || 0) + 1; }
  const isGit = run(root, 'rev-parse', '--git-dir') !== null;
  const commits = Number(run(root, 'rev-list', '--count', 'HEAD') || 0);
  const branch = isGit ? run(root, 'branch', '--show-current') : null;
  const base = MAIN.find(b => run(root, 'rev-parse', '--verify', '-q', `refs/heads/${b}`));
  // Paths only: run() trims, so the first line may have lost its leading space.
  const dirty = isGit ? (run(root, 'status', '--porcelain') || '').split('\n').map(l => l.replace(/^\s*\S+\s+"?/, '')).filter(Boolean) : [];
  const has = p => fs.existsSync(path.join(root, p));
  const manifest = readJson(path.join(root, '.claude', 'ai-dev-kit.json'));
  const kitUncommitted = isGit && Boolean(manifest) && !run(root, 'ls-files', '.claude/ai-dev-kit.json');
  const kits = kitUncommitted ? /^(\.claude\/|AGENTS\.md|CLAUDE\.md|\.gitignore|\.gitattributes)/ : /^\.claude\//;
  const s = {
    project: code.length ? 'existing' : 'empty',
    startedWithoutKit: Boolean(manifest?.adopted),
    codeFiles: code.length,
    languages: Object.entries(ext).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]),
    testFiles: code.filter(f => TEST.test(f)).length,
    git: isGit, commits, branch,
    ahead: branch && base && !MAIN.includes(branch) ? Number(run(root, 'rev-list', '--count', `${base}..HEAD`) || 0) : 0,
    dirty: dirty.filter(l => !kits.test(l)).length,
    kitUncommitted,
    people: countPeople((run(root, 'log', '--since=180.days', '--format=%aN|%aE') || '').split('\n')),
    remote: Boolean(run(root, 'remote')),
    github: /github\.com/i.test(run(root, 'remote', '-v') || ''),
    process: has('docs/prd_progress.json') ? 'full' : has('docs/plan.md') ? 'short' : 'none',
    missingDocs: [],
  };
  if (s.project === 'existing') s.missingDocs = missingDocs(files, readJson(path.join(root, 'docs', 'kit.json'))?.offered);
  if (s.project === 'existing' && s.github) {
    const dir = path.join(root, '.github', 'workflows');
    const on = fs.existsSync(dir) && fs.readdirSync(dir).some(f => fs.readFileSync(path.join(dir, f), 'utf8').includes('.claude/check.mjs'));
    if (!on && !('pr-check' in (readJson(path.join(root, 'docs', 'kit.json'))?.offered || {}))) s.missingDocs.push('pr-check');
  }
  return s;
}

export function render(s, next) {
  const n = (x, one, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
  const out = ['ai-dev-kit: situation of this project, computed from the files and git. Do not ask the user about it.'];
  out.push(s.project === 'empty' ? '- Project: new, no code yet.'
    : `- Project: existing code${s.startedWithoutKit ? ', started without the kit' : ''}; ${n(s.codeFiles, 'code file')} (${s.languages.join(', ')}), ${n(s.testFiles, 'of them a test', 'of them tests')}.`);
  if (!s.git) out.push('- Git: not a repository.');
  else {
    out.push(`- Git: branch ${s.branch || '(detached)'}${s.ahead ? ` with ${n(s.ahead, 'commit')} not merged` : ''}, ${n(s.commits, 'commit')}${s.dirty ? `, ${n(s.dirty, 'file')} of the user with uncommitted changes` : ''}${s.remote ? ', has a remote' : ', no remote'}.`);
    out.push(`- People: ${s.people > 1 ? `team, ${s.people} authors in the last 180 days` : 'one person'}.`);
  }
  out.push(`- Process: ${s.process === 'none' ? 'none yet' : `${s.process} path`}${next ? `; next: ${next}` : ''}.`);
  if (s.kitUncommitted) out.push('- The kit was just installed and is not committed.');
  if (s.missingDocs.length) out.push(`- Documents missing and never offered: ${s.missingDocs.join(', ')}.`);
  out.push('When the user asks to build, change, fix or continue something in this project, start with the `request` skill, whatever words they use. Questions and conversation need no skill.');
  return out.join('\n');
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  try {
    if (process.env.CLAUDE_PROJECT_DIR) process.chdir(process.env.CLAUDE_PROJECT_DIR);
    const root = run(process.cwd(), 'rev-parse', '--show-toplevel') || process.cwd();
    const s = situation(root);
    let next = '';
    if (s.process !== 'none') try { next = (await import('../../status/scripts/status.mjs')).collect().next; } catch { /* optional */ }
    console.log(process.argv.includes('--json') ? JSON.stringify({ ...s, next }, null, 2) : render(s, next));
  } catch { /* a courtesy: never get in the way */ }
}
