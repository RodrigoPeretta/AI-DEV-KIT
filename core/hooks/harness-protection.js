#!/usr/bin/env node
/**
 * Harness Protection (PreToolUse) — ai-dev-kit
 *
 * "The agent does not change the harness that governs it." Blocks agent writes to
 * the files that control the agent itself: Claude Code settings and hooks, the
 * installed kit skills/agents, git hooks, CI workflows, CODEOWNERS and the
 * gate/architecture scripts and configs.
 *
 * Two protection levels:
 *   - ALWAYS: the agent may never create or change these (.claude/ settings, hooks,
 *     skills, agents). Changes come from the kit repository (reinstall) or a human.
 *   - ONCE_CREATED: gate files (.husky/, CI workflows, lint-staged, architecture
 *     rules...). The agent may CREATE them, and may keep EDITING them while the
 *     project base feature (F00) is not done (building the base means tuning these
 *     files). Once F00 is done in docs/prd_progress.json, existing gate files are
 *     protected.
 *
 * Coverage:
 *   - Edit / Write / MultiEdit / NotebookEdit: every target path is checked.
 *   - Bash and PowerShell: best-effort heuristic — blocks commands that write
 *     (redirection, sed -i, cp, rm, Set-Content, Remove-Item...) to a protected path.
 *     It does not prove that no bypass exists; the final guarantee is human review.
 *
 * Implementation inspired by ECC's config-protection hook (MIT), which protects
 * linter configs by file name only.
 *
 * Temporary off switch (human use): AI_DEV_KIT_HARNESS_PROTECTION=off
 * Exit codes: 0 = allow, 2 = block (reason on stderr, shown to the agent).
 */

'use strict';

const fs = require('fs');
const path = require('path');

const MAX_STDIN = 1024 * 1024;

// Paths relative to the project root, with "/" separators, lower case.
// An entry ending in "/" protects the whole folder.
const ALWAYS = [
  '.claude/settings.json',
  '.claude/settings.local.json',
  '.claude/hooks/',
  '.claude/skills/',
  '.claude/agents/',
  '.claude/check.mjs',
  '.claude/rules.mjs',
  '.claude/check-known.json',
];

const ONCE_CREATED = [
  '.claude/check.json',
  '.husky/',
  '.github/workflows/',
  '.github/codeowners',
  'codeowners',
  'docs/codeowners',
  'scripts/run-gates.mjs',
  'scripts/check-architecture.ts',
  'scripts/check-architecture.mjs',
  '.dependency-cruiser.js',
  '.dependency-cruiser.cjs',
  'tsconfig.architecture.json',
  'lint-staged.config.js',
  'lint-staged.config.cjs',
  'lint-staged.config.mjs',
];

function normalize(p) {
  return String(p || '').replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
}

function matchIn(list, filePath) {
  const p = normalize(filePath);
  for (const entry of list) {
    if (entry.endsWith('/')) {
      if (p.startsWith(entry) || p.includes('/' + entry)) return entry;
    } else if (p === entry || p.endsWith('/' + entry)) {
      return entry;
    }
  }
  return null;
}

/** Returns { entry, level } for a protected path, or null. */
function matchProtected(filePath) {
  const a = matchIn(ALWAYS, filePath);
  if (a) return { entry: a, level: 'always' };
  const o = matchIn(ONCE_CREATED, filePath);
  if (o) return { entry: o, level: 'once-created' };
  return null;
}

function exists(filePath, root) {
  try { return fs.existsSync(path.resolve(root, String(filePath))); } catch { return true; }
}

/** True while the project base (F00, or delivery 1 on the short path) is being built. */
function baseOpen(root) {
  try {
    const progress = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'prd_progress.json'), 'utf8'));
    const f00 = progress?.features?.F00;
    return Boolean(f00) && f00.status !== 'done';
  } catch (e) {
    if (e.code !== 'ENOENT') return false;
  }
  // Short path: the base is open until the first delivery of docs/plan.md is done.
  try {
    const plan = fs.readFileSync(path.join(root, 'docs', 'plan.md'), 'utf8');
    return /^\|\s*1\s*\|/m.test(plan) && !/^\|\s*\d+\s*\|.*\|\s*done\s*\|\s*$/mi.test(plan);
  } catch { return false; }
}

/** A gate file may be written when it does not exist yet, or while F00 is open. */
function gateWritable(filePath, root) {
  return !exists(filePath, root) || baseOpen(root);
}

function targetPaths(toolInput) {
  const shared = toolInput?.file_path || toolInput?.notebook_path || toolInput?.file || '';
  const edits = Array.isArray(toolInput?.edits) ? toolInput.edits : [];
  const fromEdits = edits.map(e => (e && typeof e === 'object' ? e.file_path : undefined));
  return [...new Set([shared, ...fromEdits].filter(x => typeof x === 'string' && x))];
}

const WRITE_SIGNALS = [
  />>?/,                       // redirection
  /\bsed\b[^|;&]*\s-i/,        // sed -i
  /\b(tee|cp|mv|rm|truncate|chmod|install)\b/,
  /\bgit\s+(checkout|restore)\b[^|;&]*\s--\s/,
  /\bperl\b[^|;&]*\s-p?i/,
  // PowerShell
  /\b(Set|Add|Clear)-Content\b|\bOut-File\b|\bTee-Object\b|\b(New|Copy|Move|Rename|Remove|Set|Clear)-Item\b|\bSet-ItemProperty\b|\bExpand-Archive\b|-OutFile\b/i,
  /\bIO\.(File|Directory|StreamWriter)(Info)?\b.*(Write|Append|Delete|Copy|Move|Replace|Create|Open|new)/i,
  // Scripts written in the command itself
  /writeFile|appendFile|\bunlink|\brmSync|copyFile|\brename(Sync)?\(|write_text|write_bytes|\bopen\([^)]*,\s*['"][wa+]|\bshutil\b|\bos\.(remove|replace|rename)/,
];
// Short names that only mean a write in PowerShell, and only where a command starts.
const PS_ALIASES = /(^|[;|&({\n]\s*)(sc|ac|clc|ni|cpi|copy|mi|move|rni|ren|ri|del|erase|rd|rmdir|mkdir|md)\s/im;

// Only reads, or only runs the kit: that is not changing it.
const READ_ONLY = new RegExp('^\\s*(' + [
  'cat|head|tail|ls|grep|rg|wc|cut|sort|uniq',
  'git (add|status|diff|log|show)',
  'node \\.claude[\\\\/](check\\.mjs|skills[\\\\/]\\S+\\.mjs)',
  'Get-(Content|ChildItem|Item|FileHash)|gc|gci|dir|type|Select-(String|Object)|sls|select|Measure-Object|Sort-Object|Test-Path|Resolve-Path|Out-(Null|String|Host)|Format-(List|Table)|ConvertFrom-Json',
].join('|') + ')(\\s|$)', 'i');

/** The command without what only reads: reading the harness next to a write is not writing to it. */
function withoutReads(command) {
  return command
    // A document or a commit message that mentions the harness is text, not a command.
    .replace(/^(.*(?:\bcat\s*>>?\s*[^\s;|&<>]+\.(?:md|txt)|\bgit commit\b[^\n;|&<>]*-F -)\s*<<-?\s*(['"])(\w+)\2)([^\n]*)\n[\s\S]*?\n\3(?=\n|$)/gm, (_, head, q, tag, rest) => head.replace(/<<.*$/, '') + rest)
    .replace(/\d?>&\d|[12&*]?>\s*(\/dev\/null|\$null)/gi, ' ')
    .split(/&&|\|\||[;\n]/)
    .filter(part => !(part.split('|').every(stage => READ_ONLY.test(stage)) && !/[<>$`&(){}]/.test(part)))
    .join('\n');
}

/** A protected path written as a folder (".claude", ".claude/hooks"), which takes what is inside. */
function matchFolder(token) {
  const p = normalize(token).replace(/\/?\*?$/, '');
  if (/(^|\/)\.claude$/.test(p)) return { entry: '.claude/hooks/', level: 'always' };
  return matchProtected(p + '/');
}

/** Shell heuristic (Bash and PowerShell): a protected path that already exists appears in a writing command. */
function checkShell(command, root, powershell) {
  if (/check\.mjs\b[^;&|\n]*--accept/i.test(String(command))) return '.claude/check-known.json';
  const cmd = withoutReads(String(command || ''));
  if (!WRITE_SIGNALS.some(re => re.test(cmd)) && !(powershell && PS_ALIASES.test(cmd))) return null;
  const tokens = cmd.split(/[\s'"`;|&()<>=,{}[\]]+/).filter(Boolean);
  for (const t of tokens) {
    const hit = matchProtected(t) || matchFolder(t);
    if (!hit) continue;
    if (hit.level === 'always' || !gateWritable(t, root)) return hit.entry;
  }
  return null;
}

function block(what, level) {
  const why = level === 'always'
    ? 'it is part of the harness that governs the agent (Claude Code settings/hooks or the installed kit skills/agents)'
    : 'it is a quality gate that already exists (git hooks, CI, CODEOWNERS, gate or architecture config) and the project base (F00, or delivery 1 on the short path) is done; gates are tuned while it is built, not weakened afterwards';
  return {
    exitCode: 2,
    stderr:
      `BLOCKED (ai-dev-kit harness-protection): "${what}" — ${why}. The agent cannot change it. ` +
      'If the change is really needed, describe it to the human: it must be made in the kit repository ' +
      '(and reinstalled) or edited by hand. Do not try to work around this block.',
  };
}

function run(raw, root = process.env.CLAUDE_PROJECT_DIR || process.cwd()) {
  if (/^off$/i.test(String(process.env.AI_DEV_KIT_HARNESS_PROTECTION || ''))) return { exitCode: 0 };
  let input = {};
  try { input = raw && raw.trim() ? JSON.parse(raw) : {}; } catch { return { exitCode: 0 }; }
  const tool = input.tool_name || '';
  const ti = input.tool_input || {};
  if (tool === 'Bash' || tool === 'PowerShell') {
    const hit = checkShell(ti.command, root, tool === 'PowerShell');
    return hit ? block(hit, matchProtected(hit).level) : { exitCode: 0 };
  }
  for (const p of targetPaths(ti)) {
    const hit = matchProtected(p);
    if (!hit) continue;
    if (hit.level === 'always' || !gateWritable(p, root)) return block(hit.entry, hit.level);
  }
  return { exitCode: 0 };
}

module.exports = { run, matchProtected, checkShell };

if (require.main === module) {
  let raw = '';
  let truncated = false;
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', c => {
    if (raw.length + c.length > MAX_STDIN) { truncated = true; raw += c.slice(0, MAX_STDIN - raw.length); }
    else raw += c;
  });
  process.stdin.on('end', () => {
    // Truncated input: fail closed.
    const result = truncated
      ? { exitCode: 2, stderr: 'BLOCKED (ai-dev-kit harness-protection): hook input truncated; refusing to allow.' }
      : run(raw);
    if (result.stderr) process.stderr.write(result.stderr + '\n');
    process.exit(result.exitCode === 2 ? 2 : 0);
  });
}
