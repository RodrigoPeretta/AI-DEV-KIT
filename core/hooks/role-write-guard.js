#!/usr/bin/env node
/**
 * Role Write Guard (PreToolUse) — ai-dev-kit
 *
 * Least privilege per role: restricts which project paths a role agent may write
 * with Edit / Write / MultiEdit / NotebookEdit. Configured in each agent's
 * frontmatter `hooks` (agent-scoped hooks run only while that agent is active).
 *
 * Usage (in .claude/agents/<role>.md):
 *   node "$CLAUDE_PROJECT_DIR/.claude/hooks/role-write-guard.js" --role tester \
 *        --allow "**\/*.test.*" --allow "**\/tests/**" ...
 *   node ... --role developer --deny "docs/decisions/**" --deny "docs/**\/contract.md"
 *
 * Rules:
 *   - Paths are compared relative to the project root ($CLAUDE_PROJECT_DIR, else cwd),
 *     with "/" separators and case-insensitively.
 *   - Paths OUTSIDE the project (temp dirs) are always allowed.
 *   - If any --allow is given, the path must match at least one allow pattern.
 *   - A path matching any --deny pattern is blocked (deny wins over allow).
 *   - Glob: "**" = any number of directories, "*" = anything except "/", "?" = one char.
 *
 * Why: limiting capability is more reliable than trusting the model's behavior
 * (least privilege at the tool layer).
 * Bash cannot be path-restricted here; the global harness-protection hook covers the
 * harness paths for every agent, and the review catches out-of-role edits.
 *
 * Exit codes: 0 = allow, 2 = block (reason on stderr, shown to the agent).
 */
'use strict';
const path = require('path');

function parseArgs(argv) {
  const out = { role: 'agent', allow: [], deny: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--role') out.role = argv[++i];
    else if (a === '--allow') out.allow.push(argv[++i]);
    else if (a === '--deny') out.deny.push(argv[++i]);
  }
  return out;
}

function globToRegex(glob) {
  let re = '';
  const g = glob.replace(/\\/g, '/').toLowerCase();
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        // "**/" or trailing "**"
        if (g[i + 2] === '/') { re += '(?:.*/)?'; i += 2; }
        else { re += '.*'; i += 1; }
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if ('.+^${}()|[]'.includes(c)) re += '\\' + c;
    else re += c;
  }
  return new RegExp('^' + re + '$');
}

function relToProject(filePath, root) {
  const abs = path.resolve(root, String(filePath || ''));
  const rel = path.relative(root, abs);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null; // outside project
  return rel.replace(/\\/g, '/').toLowerCase();
}

function targetPaths(ti) {
  const shared = ti?.file_path || ti?.notebook_path || ti?.file || '';
  const edits = Array.isArray(ti?.edits) ? ti.edits : [];
  return [...new Set([shared, ...edits.map(e => e && e.file_path)].filter(x => typeof x === 'string' && x))];
}

function check(input, opts, root) {
  const tool = input?.tool_name || '';
  if (!/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return { exitCode: 0 };
  const allowRe = opts.allow.map(globToRegex);
  const denyRe = opts.deny.map(globToRegex);
  for (const p of targetPaths(input.tool_input || {})) {
    const rel = relToProject(p, root);
    if (rel === null) continue; // outside the project: temp files etc.
    if (denyRe.some(r => r.test(rel))) {
      return block(opts.role, rel, `matches a path this role must not write (${opts.deny.join(', ')})`);
    }
    if (allowRe.length && !allowRe.some(r => r.test(rel))) {
      return block(opts.role, rel, `outside what this role may write (${opts.allow.join(', ')})`);
    }
  }
  return { exitCode: 0 };
}

function block(role, rel, why) {
  return {
    exitCode: 2,
    stderr: `BLOCKED (ai-dev-kit role-write-guard): the ${role} role cannot write "${rel}" — ${why}. ` +
      'Stay within your role. If this change is really needed, report it (it belongs to another role or to the human); do not work around this block.'
  };
}

module.exports = { check, globToRegex, relToProject, parseArgs };

if (require.main === module) {
  const opts = parseArgs(process.argv.slice(2));
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', c => { raw += c; });
  process.stdin.on('end', () => {
    let input = {};
    try { input = raw.trim() ? JSON.parse(raw) : {}; } catch { process.exit(0); }
    const r = check(input, opts, root);
    if (r.stderr) process.stderr.write(r.stderr + '\n');
    process.exit(r.exitCode === 2 ? 2 : 0);
  });
}
