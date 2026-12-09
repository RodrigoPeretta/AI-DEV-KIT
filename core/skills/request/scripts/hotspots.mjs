#!/usr/bin/env node
// ai-dev-kit — where to be careful in a project that already exists: code files that change
// a lot, were fixed a lot and that no test mentions. From git history; no model involved.
//
// Usage: node .claude/skills/request/scripts/hotspots.mjs [--json]

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { projectFiles, codeFiles, TEST } from './situation.mjs';

const FIX = /\b(fix(es|ed)?|bug|hotfix|corrig\w*|correção|correcao|conserta\w*|ajusta erro|erro)\b/i;
const MIN_COMMITS = 10;

/** Commits from "git log --format=%x00%s --name-only -z"-like text: [{ subject, files }]. */
export function parseLog(text) {
  return text.split('\u0001').slice(1).map(c => {
    const [subject, ...files] = c.split('\n');
    return { subject, files: files.map(f => f.trim()).filter(Boolean) };
  });
}

export function hotspots(commits, files, read) {
  const code = codeFiles(files).filter(f => !TEST.test(f) && !/(^|\/)(migrations?|generated)\//i.test(f));
  const tests = codeFiles(files).filter(f => TEST.test(f)).map(f => `${f}\n${read(f)}`).join('\n');
  const stat = new Map(code.map(f => [f, { file: f, changes: 0, fixes: 0 }]));
  for (const c of commits) {
    if (c.files.length > 50) continue; // moves and mass reformatting say nothing
    for (const f of new Set(c.files)) {
      const s = stat.get(f);
      if (s) { s.changes++; if (FIX.test(c.subject)) s.fixes++; }
    }
  }
  return [...stat.values()]
    .filter(s => s.changes >= 3 || s.fixes >= 1)
    .map(s => {
      const name = path.posix.basename(s.file).replace(/\.[^.]+$/, '');
      const word = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
      return { ...s, lines: read(s.file).split('\n').length, inTests: !/^(index|page|route|main|app)$/i.test(name) && word.test(tests) };
    })
    .sort((a, b) => score(b) - score(a))
    .slice(0, 10);
}
const score = s => (s.changes + 3 * s.fixes) * (s.inTests ? 1 : 2);

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let log = '';
  try {
    log = execFileSync('git', ['-C', root, '-c', 'core.quotepath=off', 'log', '--no-merges', '-n', '2000', '--since=2.years', '--format=%x01%s', '--name-only', '--relative'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  } catch { /* no git: no history */ }
  const commits = parseLog(log);
  const read = f => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return ''; } };
  const top = hotspots(commits, projectFiles(root), read);
  if (process.argv.includes('--json')) console.log(JSON.stringify({ commits: commits.length, top }, null, 2));
  else if (commits.length < MIN_COMMITS) console.log(`Only ${commits.length} commits in the history: too little to say where problems happen. Judge by the code alone, and say so.`);
  else {
    console.log(`Most delicate files, from ${commits.length} commits of the last 2 years (fixes are guessed from commit messages; "in tests" means only that a test mentions the file):`);
    if (!top.length) console.log('- none stands out yet.');
    for (const s of top) console.log(`- ${s.file}: ${s.changes} changes, ${s.fixes} fixes, ${s.lines} lines, ${s.inTests ? 'in tests' : 'NOT in tests'}`);
  }
}
