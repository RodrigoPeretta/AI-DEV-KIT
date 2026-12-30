#!/usr/bin/env node
// ai-dev-kit — validate the kit itself. Run before committing changes to the kit:
//   node validate.mjs
//
// Checks:
//   - skill and agent frontmatter (YAML "key: value" without a bare ": " inside an
//     unquoted value — Claude Code silently ignores files whose YAML does not parse),
//     name = folder/file name, description present;
//   - skills preloaded by agents exist and do not set disable-model-invocation;
//   - a skill that tells the model to invoke another skill does not point to one
//     with disable-model-invocation (only the user could call it);
//   - settings.json template is valid JSON;
//   - no local absolute paths or private references in tracked files;
//   - hook tests pass.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KIT = path.dirname(fileURLToPath(import.meta.url));
const errors = [];
const relKit = f => path.relative(KIT, f).split(path.sep).join('/');
const err = (f, m) => errors.push(`${relKit(f)}: ${m}`);
const listDir = d => (fs.existsSync(d) ? fs.readdirSync(d) : []);

function frontmatter(file) {
  const t = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n/.exec(t);
  if (!m) { err(file, 'no frontmatter'); return null; }
  const fm = {}; let key = null;
  for (const line of m[1].split('\n')) {
    const top = /^([A-Za-z][\w-]*):(.*)$/.exec(line);
    if (top) {
      key = top[1]; const val = top[2].trim(); fm[key] = val;
      const quoted = /^(["']).*\1$/.test(val) || val === '' || val === '>-' || val === '|' || val === '>';
      if (!quoted && /:\s/.test(val)) err(file, `value of "${key}" contains an unquoted ": " (invalid YAML)`);
    } else if (key && /^\s+-\s+(.*)$/.test(line) && !/^\s{4,}/.test(line)) {
      const item = /^\s+-\s+(.*)$/.exec(line)[1].trim();
      fm[key] = (Array.isArray(fm[key]) ? fm[key] : []).concat(item);
    }
  }
  return fm;
}
const unquote = v => (typeof v === 'string' ? v.replace(/^(["'])(.*)\1$/, '$2') : v);

// Skills (folders starting with "_" hold shared references, not skills)
const skillsDir = path.join(KIT, 'core/skills');
const skills = {};
for (const name of listDir(skillsDir).filter(n => !n.startsWith('_'))) {
  const f = path.join(skillsDir, name, 'SKILL.md');
  if (!fs.existsSync(f)) { err(path.join(skillsDir, name), 'skill folder without SKILL.md'); continue; }
  const fm = frontmatter(f); if (!fm) continue;
  if (unquote(fm.name) !== name) err(f, `name "${unquote(fm.name)}" differs from folder "${name}"`);
  if (!fm.description) err(f, 'no description');
  skills[name] = { dmi: unquote(fm['disable-model-invocation']) === 'true' };
  // A skill that talks to the user carries the question rule in its own Rules: the shared file is not always read
  const body = fs.readFileSync(f, 'utf8');
  const rules = body.split(/^## Rules\s*$/m)[1] || '';
  if (body.includes('interaction-rules.md') && !/AskUserQuestion/.test(rules.split(/^## /m)[0])) err(f, 'talks to the user (interaction-rules.md) but its Rules do not say that choices and approvals go through AskUserQuestion');
}
for (const name of Object.keys(skills)) {
  const f = path.join(skillsDir, name, 'SKILL.md');
  const re = /invoke the `([a-z0-9-]+)` skill/gi;
  const body = fs.readFileSync(f, 'utf8');
  let m;
  while ((m = re.exec(body))) {
    const t = m[1];
    if (t !== name && skills[t]?.dmi) err(f, `tells the model to invoke "${t}", which has disable-model-invocation (only the user can call it)`);
  }
}

// Agents
const agentsDir = path.join(KIT, 'core/agents');
const agentFiles = listDir(agentsDir).filter(x => x.endsWith('.md'));
for (const file of agentFiles) {
  const f = path.join(agentsDir, file);
  const fm = frontmatter(f); if (!fm) continue;
  if (unquote(fm.name) !== file.replace(/\.md$/, '')) err(f, `name "${unquote(fm.name)}" differs from the file name`);
  if (!fm.description) err(f, 'no description');
  for (const s of Array.isArray(fm.skills) ? fm.skills : []) {
    if (!skills[s]) err(f, `preloaded skill "${s}" does not exist in the kit`);
    else if (skills[s].dmi) err(f, `skill "${s}" has disable-model-invocation and cannot be preloaded`);
  }
}

// settings.json template
try { JSON.parse(fs.readFileSync(path.join(KIT, 'core/templates/settings.json'), 'utf8')); }
catch (e) { err(path.join(KIT, 'core/templates/settings.json'), `invalid JSON: ${e.message}`); }

// Tracked files: no local absolute paths or private references (public repository)
const FORBIDDEN = [
  [/\b[A-Za-z]:\\(Users|Pessoal)\\/i, 'local Windows path'],
  [/\/(home|Users)\/[a-z][\w.-]+\//, 'local home path'],
  [/fullcycle|videomax|posia/i, 'private reference'],
  [/Full\s?Cycle/, 'private reference'],
];
let tracked = [];
try { tracked = execFileSync('git', ['-C', KIT, 'ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean); } catch {}
for (const f of tracked) {
  if (f === 'validate.mjs' || /\.(png|jpg|gif|ico)$/i.test(f)) continue;
  const text = fs.readFileSync(path.join(KIT, f), 'utf8');
  for (const [re, what] of FORBIDDEN) {
    const m = re.exec(text);
    if (m) err(path.join(KIT, f), `${what}: "${m[0]}"`);
  }
}

// Tests (every *.test.js / *.test.mjs under core/)
const walkAll = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walkAll(path.join(d, e.name)) : [path.join(d, e.name)]);
for (const t of walkAll(path.join(KIT, 'core')).filter(x => /\.test\.m?js$/.test(x))) {
  try { execFileSync(process.execPath, [t], { stdio: 'pipe' }); }
  catch (e) {
    const fails = (e.stdout || '').toString().split('\n').filter(l => l.startsWith('FAIL')).join('\n');
    err(t, 'tests failed:\n' + (fails || String(e.stderr || e.message).slice(0, 500)));
  }
}

if (errors.length) {
  console.error(`ai-dev-kit: ${errors.length} problem(s)\n- ` + errors.join('\n- '));
  process.exit(1);
}
console.log(`ai-dev-kit ok — ${Object.keys(skills).length} skills, ${agentFiles.length} agents, settings.json valid, no private references, tests passing`);
