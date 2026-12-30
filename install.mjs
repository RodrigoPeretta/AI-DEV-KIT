#!/usr/bin/env node
// ai-dev-kit — install or update the kit in a project.
//
// Usage:  node install.mjs <project-folder> [--dry-run] [--stack-skills]
//
// - Copies core/skills, core/agents and core/hooks (without tests) to <project>/.claude/.
// - Creates AGENTS.md and CLAUDE.md in the project root only if they do not exist.
// - A project that already has code is ADOPTED: its instructions, commit style and line
//   endings stay as they are; AGENTS.md gets a short block and CLAUDE.md imports it.
// - Creates .claude/settings.json or MERGES the kit's hooks and attribution into it.
// - Installs the commit-msg git hook (unless the project already manages its hooks).
// - Appends to .gitignore and .gitattributes what the kit needs.
// - --stack-skills: also installs what the project staged in stack/, except the guideline (read in place):
//   stack/skills/* → .claude/skills/, and stack/permissions.json merged into settings.
// - Writes .claude/ai-dev-kit.json (kit version + installed files). Reinstalling updates;
//   files the kit installed before and no longer ships are removed.
//
// node install.mjs --machine   once per computer: installs the personal skill "install-kit", so that
// "install the kit here" works in any project. --dry-run shows what it would write.
//
// Run by the human (or with their approval): once installed, the harness-protection hook
// stops the agent from editing .claude/. Skill changes are made in the kit and reinstalled.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { projectFiles, codeFiles } from './core/skills/request/scripts/situation.mjs';
import { ciAdvice } from './core/check/check.mjs';

const KIT = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const stackSkills = args.includes('--stack-skills');
const target = args.find(a => !a.startsWith('--'));

function die(msg) { console.error(`error: ${msg}`); process.exit(1); }

if (args.includes('--machine')) {
  const dest = path.join(os.homedir(), '.claude', 'skills', 'install-kit', 'SKILL.md');
  const text = fs.readFileSync(path.join(KIT, 'core/templates/install-kit-skill.md'), 'utf8').replaceAll('{{KIT}}', KIT.split(path.sep).join('/'));
  if (fs.existsSync(dest) && !fs.readFileSync(dest, 'utf8').includes('ai-dev-kit')) die(`${dest} exists and is not the kit's`);
  if (!dryRun) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, text); }
  console.log(`${dryRun ? 'would write' : 'wrote'} ${dest}\nIn any project, say "install the kit here".`);
  process.exit(0);
}
if (!target) die('give the project folder: node install.mjs <project-folder> [--dry-run]');
const PROJ = path.resolve(target);
if (!fs.existsSync(PROJ) || !fs.statSync(PROJ).isDirectory()) die(`folder not found: ${PROJ}`);
if (path.relative(KIT, PROJ) === '') die('the project folder cannot be the kit itself');

const log = { copied: [], removed: [], created: [], skipped: [], merged: [], warnings: [] };
const rel = p => path.relative(PROJ, p).split(path.sep).join('/');
const git = (...a) => execFileSync('git', ['-C', PROJ, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

function write(dest, content) {
  if (dryRun) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
}

// 0) Ground check: git repository owned by someone else ("dubious ownership").
let isGit = fs.existsSync(path.join(PROJ, '.git'));
if (isGit) {
  try { git('status', '--porcelain'); }
  catch (e) {
    const msg = String(e.stderr || e.message);
    if (/dubious ownership/i.test(msg)) {
      die('git refuses this repository ("dubious ownership"): it was probably created from an Administrator terminal. ' +
        'Recreate the folder from a normal terminal (preferred) instead of adding a safe.directory exception.');
    }
  }
}

// A project that already had code before the kit keeps its own ways (see step 3).
const manifestPath = path.join(PROJ, '.claude', 'ai-dev-kit.json');
const prevManifest = (() => { try { return JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch { return null; } })();
const adopted = fs.existsSync(manifestPath) ? Boolean(prevManifest?.adopted) : codeFiles(projectFiles(PROJ)).length > 0;

// 1) Kit files → .claude/
const MAP = [
  ['core/skills', '.claude/skills'],
  ['core/agents', '.claude/agents'],
  ['core/hooks', '.claude/hooks'],
  ['core/check', '.claude'],
];
const installed = [];
/** The project's linter must not fail because of the kit's scripts. */
function kitFile(file) {
  const raw = fs.readFileSync(file);
  if (!/\.js$/.test(file)) return raw; // the CommonJS ones; the others pass
  return raw.toString('utf8').replace(/^(#!.*\r?\n)?/, '$1/* eslint-disable */\n');
}
for (const [from, to] of MAP) {
  const src = path.join(KIT, from);
  for (const file of walk(src)) {
    if (/\.test\.(c|m)?js$/.test(file)) continue; // tests stay in the kit
    const dest = path.join(PROJ, to, path.relative(src, file));
    write(dest, kitFile(file));
    installed.push(rel(dest));
    log.copied.push(rel(dest));
  }
}

// 1b) Stack pack staged by the project (human-run install: the agent cannot write .claude/)
const stackInstalled = [];
if (stackSkills) {
  const src = path.join(PROJ, 'stack', 'skills');
  const files = walk(src).filter(f => path.relative(src, f).split(path.sep)[0] !== 'project-guideline');
  for (const file of files) {
    const dest = path.join(PROJ, '.claude', 'skills', path.relative(src, file));
    write(dest, fs.readFileSync(file));
    stackInstalled.push(rel(dest));
  }
  if (files.length) log.created.push(`stack skills (${new Set(stackInstalled.map(f => f.split('/')[2])).size}) from stack/skills/`);
}

// 1c) The guideline is read from stack/; an installed copy of older versions would go stale
const oldGuideline = path.join(PROJ, '.claude', 'skills', 'project-guideline');
if (fs.existsSync(oldGuideline) && fs.existsSync(path.join(PROJ, 'stack', 'skills', 'project-guideline', 'SKILL.md'))) {
  if (!dryRun) fs.rmSync(oldGuideline, { recursive: true });
  log.removed.push('.claude/skills/project-guideline (read from stack/skills/ now)');
}

// 2) Remove what the kit installed before and no longer ships
if (fs.existsSync(manifestPath)) {
  try {
    const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const f of prev.files || []) {
      if (!installed.includes(f) && !stackInstalled.includes(f) && f.startsWith('.claude/') && fs.existsSync(path.join(PROJ, f))) {
        if (!dryRun) fs.rmSync(path.join(PROJ, f));
        log.removed.push(f);
      }
    }
  } catch { log.warnings.push('previous manifest unreadable; nothing removed'); }
}

// 3) Root templates — only if missing; in an adopted project, a managed block
if (adopted) {
  const block = fs.readFileSync(path.join(KIT, 'core/templates/AGENTS-existing.md'), 'utf8').trim();
  const agents = path.join(PROJ, 'AGENTS.md');
  const old = fs.existsSync(agents) ? fs.readFileSync(agents, 'utf8') : '';
  const managed = /<!-- ai-dev-kit:begin[\s\S]*?<!-- ai-dev-kit:end -->/;
  const text = managed.test(old) ? old.replace(managed, () => block) : (old ? `${old.trimEnd()}\n\n` : '# AGENTS.md\n\n') + block + '\n';
  const lf = t => t.replaceAll(String.fromCharCode(13), ''); // git may check the file out with CRLF
  if (lf(text) !== lf(old)) { write(agents, text); (old ? log.merged : log.created).push(old ? 'AGENTS.md (kit block)' : 'AGENTS.md'); }
  const claude = path.join(PROJ, 'CLAUDE.md');
  const oldClaude = fs.existsSync(claude) ? fs.readFileSync(claude, 'utf8') : '';
  if (!/@(\.\/)?AGENTS\.md/.test(oldClaude)) {
    write(claude, oldClaude ? `${oldClaude.trimEnd()}\n\n@AGENTS.md\n` : '@AGENTS.md\n');
    (oldClaude ? log.merged : log.created).push(oldClaude ? 'CLAUDE.md (imports AGENTS.md)' : 'CLAUDE.md');
  }
  const cf = path.join(PROJ, '.claude', 'commit-format.json');
  if (!fs.existsSync(cf)) { write(cf, JSON.stringify({ adopted: true }, null, 2) + '\n'); log.created.push('.claude/commit-format.json'); }
} else for (const name of ['AGENTS.md', 'CLAUDE.md']) {
  const dest = path.join(PROJ, name);
  if (fs.existsSync(dest)) { log.skipped.push(`${name} (exists; compare with core/templates/${name})`); continue; }
  write(dest, fs.readFileSync(path.join(KIT, 'core/templates', name)));
  log.created.push(name);
}

// 4) settings.json — create, or merge the kit's hooks and attribution
const kitSettings = JSON.parse(fs.readFileSync(path.join(KIT, 'core/templates/settings.json'), 'utf8'));
const settingsPath = path.join(PROJ, '.claude', 'settings.json');
if (!fs.existsSync(settingsPath)) {
  write(settingsPath, JSON.stringify(kitSettings, null, 2) + '\n');
  log.created.push('.claude/settings.json');
} else {
  let current;
  try { current = JSON.parse(fs.readFileSync(settingsPath, 'utf8')); }
  catch { die('.claude/settings.json exists but is not valid JSON; fix it and run again'); }
  const changes = [];
  current.hooks ??= {};
  let added = 0, updated = 0;
  for (const [event, entries] of Object.entries(kitSettings.hooks)) {
    current.hooks[event] ??= [];
    const existingCmds = new Set(current.hooks[event].flatMap(e => (e.hooks || []).map(h => h.command)));
    for (const entry of entries) {
      if (entry.hooks.every(h => existingCmds.has(h.command))) {
        // The kit's own hook, installed by an older version that watched fewer tools.
        const same = current.hooks[event].find(e => JSON.stringify((e.hooks || []).map(h => h.command)) === JSON.stringify(entry.hooks.map(h => h.command)));
        if (same && entry.matcher) {
          const tools = new Set([...(same.matcher || '').split('|'), ...entry.matcher.split('|')].filter(Boolean));
          if (same.matcher && same.matcher !== '*' && tools.size > same.matcher.split('|').length) { same.matcher = [...tools].join('|'); updated++; }
        }
        continue;
      }
      current.hooks[event].push(entry);
      added++;
    }
  }
  if (added) changes.push(`+${added} hooks`);
  if (updated) changes.push(`${updated} hooks watch more tools`);
  current.permissions ??= {};
  for (const key of ['allow', 'deny']) {
    const list = new Set(current.permissions[key] || []);
    const before = list.size;
    for (const p of kitSettings.permissions?.[key] || []) list.add(p);
    if (list.size > before) { current.permissions[key] = [...list]; changes.push(`+${list.size - before} ${key} rules`); }
  }
  if (current.attribution === undefined) { current.attribution = kitSettings.attribution; changes.push('attribution'); }
  if (changes.length) {
    if (!dryRun) fs.copyFileSync(settingsPath, settingsPath + '.bak');
    write(settingsPath, JSON.stringify(current, null, 2) + '\n');
    log.merged.push(`.claude/settings.json (${changes.join(', ')}; backup in settings.json.bak)`);
  } else log.skipped.push('.claude/settings.json (kit hooks, permissions and attribution already present)');
}

// 4b) Stack permissions staged by the project
if (stackSkills) {
  const permPath = path.join(PROJ, 'stack', 'permissions.json');
  if (fs.existsSync(permPath)) {
    let perms;
    try { perms = JSON.parse(fs.readFileSync(permPath, 'utf8')); } catch { die('stack/permissions.json is not valid JSON'); }
    const current = fs.existsSync(settingsPath) ? JSON.parse(fs.readFileSync(settingsPath, 'utf8')) : JSON.parse(JSON.stringify(kitSettings));
    current.permissions ??= {};
    let n = 0;
    for (const key of ['allow', 'deny']) {
      const list = new Set(current.permissions[key] || []);
      for (const p of perms[key] || []) if (!list.has(p)) { list.add(p); n++; }
      if (list.size) current.permissions[key] = [...list];
    }
    if (n) {
      write(settingsPath, JSON.stringify(current, null, 2) + '\n');
      log.merged.push(`.claude/settings.json (+${n} stack permissions)`);
    }
  } else log.warnings.push('--stack-skills: no stack/permissions.json');
}

// 5) commit-msg git hook
const HOOK_MARK = '# ai-dev-kit commit-msg';
const hookScript = `#!/bin/sh\n${HOOK_MARK}\nexec node "$(git rev-parse --show-toplevel)/.claude/hooks/commit-msg.js" "$1"\n`;
if (isGit) {
  let hooksPath = '';
  try { hooksPath = git('config', '--get', 'core.hooksPath'); } catch { /* not set */ }
  if (hooksPath) {
    log.warnings.push(`git hooks are managed in "${hooksPath}" (e.g. husky). Add this line to its commit-msg hook: ` +
      'node .claude/hooks/commit-msg.js "$1"');
  } else {
    const hookFile = path.join(PROJ, '.git', 'hooks', 'commit-msg');
    const existing = fs.existsSync(hookFile) ? fs.readFileSync(hookFile, 'utf8') : '';
    if (existing && !existing.includes(HOOK_MARK)) {
      log.warnings.push('.git/hooks/commit-msg already exists and is not the kit\'s; add: node .claude/hooks/commit-msg.js "$1"');
    } else {
      write(hookFile, hookScript);
      if (!dryRun) fs.chmodSync(hookFile, 0o755);
      (existing ? log.skipped : log.created).push('.git/hooks/commit-msg');
    }
  }
}

// 5b) The project's CI against project-base checklist item 18 (said, never rewritten: the workflows are the project's)
for (const w of ciAdvice(PROJ)) log.warnings.push(w);

// 6) .gitignore
const giPath = path.join(PROJ, '.gitignore');
const gi = fs.existsSync(giPath) ? fs.readFileSync(giPath, 'utf8') : '';
const wanted = ['.claude/settings.local.json', '**/.orchestrate.lock', '.claude/settings.json.bak', '.worktrees/', 'docs/progress.md', 'docs/kanban.html'];
const missing = wanted.filter(l => !gi.split(/\r?\n/).includes(l));
if (missing.length) {
  const block = (gi && !gi.endsWith('\n') ? '\n' : '') + '\n# ai-dev-kit\n' + missing.join('\n') + '\n';
  if (!dryRun) fs.appendFileSync(giPath, block);
  log.merged.push(`.gitignore (+${missing.join(', ')})`);
}

// 7) .gitattributes — LF line endings (shell scripts and hooks break with CRLF)
const gaPath = path.join(PROJ, '.gitattributes');
const ga = fs.existsSync(gaPath) ? fs.readFileSync(gaPath, 'utf8') : '';
// An adopted project: only the kit's files, or every file of the team would show as changed.
const gaWanted = adopted ? ['.claude/** text eol=lf'] : ['* text=auto eol=lf', '*.ps1 text eol=crlf', '*.cmd text eol=crlf'];
const gaMissing = gaWanted.filter(l => !ga.split(/\r?\n/).includes(l));
if (gaMissing.length) {
  const block = (ga && !ga.endsWith('\n') ? '\n' : '') + (ga ? '\n# ai-dev-kit\n' : '') + gaMissing.join('\n') + '\n';
  if (!dryRun) fs.appendFileSync(gaPath, block);
  (ga ? log.merged : log.created).push(ga ? `.gitattributes (+${gaMissing.length} rules)` : '.gitattributes');
}

// 8) Manifest (no local paths: it is committed with the project)
let prevStackFiles = [];
try { prevStackFiles = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).stack_files || []; } catch {}
let kitVersion = 'unknown';
try { kitVersion = execFileSync('git', ['-C', KIT, 'describe', '--tags', '--always', '--dirty'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch {}
write(manifestPath, JSON.stringify({
  kit: 'ai-dev-kit',
  kit_version: kitVersion,
  adopted,
  installed_at: new Date().toISOString(),
  files: installed.sort(),
  stack_files: stackSkills ? stackInstalled.sort() : prevStackFiles,
}, null, 2) + '\n');

// Report
const skills = new Set(installed.filter(f => f.startsWith('.claude/skills/') && !f.split('/')[2].startsWith('_')).map(f => f.split('/')[2]));
console.log(`ai-dev-kit ${kitVersion} → ${PROJ}${dryRun ? '  (dry run: nothing written)' : ''}`);
console.log(`  skills (${skills.size}): ${[...skills].sort().join(', ') || '-'}`);
console.log(`  agents: ${installed.filter(f => f.startsWith('.claude/agents/')).length}   hooks: ${installed.filter(f => f.startsWith('.claude/hooks/')).length} files`);
for (const [k, label] of [['created', 'created'], ['merged', 'merged'], ['skipped', 'kept'], ['removed', 'removed (no longer in the kit)']]) {
  if (log[k].length) console.log(`  ${label}: ${log[k].join('; ')}`);
}
for (const w of log.warnings) console.log(`  WARNING: ${w}`);
if (!isGit) {
  console.log('\n  WARNING: this folder is not a git repository. The kit\'s workflow uses branches and commits.');
  console.log('  Run in the project folder:  git init -b main   and install again.');
}
if (isGit && !dryRun) {
  console.log('\nCommit the installed files:');
  console.log('  git add .claude AGENTS.md CLAUDE.md .gitignore .gitattributes');
  console.log(`  git commit -m "chore(project): ${stackSkills ? 'install stack skills' : 'install ai-dev-kit'}"`);
}
console.log('\nNext steps:');
console.log('  1. Open Claude Code IN THE PROJECT FOLDER (skills and hooks load from the session folder).');
console.log('  2. Say what you want, in your own words: "I want to build...", "fix...", "continue".');
