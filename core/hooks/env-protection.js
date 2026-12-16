#!/usr/bin/env node
/**
 * Env Protection (PreToolUse) — ai-dev-kit
 *
 * "A secret value never enters the conversation." Blocks the agent from showing the
 * content of `.env`, `.env.local` and the like, with the file tools or the shell.
 * `.env.example` (and sample, template, dist, defaults, test) stays free.
 *
 * Born from a real leak: `grep -v -i key .env.local` was meant to hide the secrets and
 * printed the two whose names do not contain "key". Filtering by name does not work, so
 * a command that names one of these files is refused unless it is a known use that does
 * not show the content. The safe way to look is `node .claude/hooks/env-names.js`.
 *
 * Best effort: a script that reads the file still can (the app needs it). What the app
 * does not use should not be in the file.
 *
 * Temporary off switch (human use): AI_DEV_KIT_ENV_PROTECTION=off
 * Exit codes: 0 = allow, 2 = block (reason on stderr, shown to the agent).
 */

'use strict';

const fs = require('fs');
const path = require('path');

const MAX_STDIN = 1024 * 1024;
const NAMES_COMMAND = 'node .claude/hooks/env-names.js';

const FREE = /^\.env\.([\w-]+\.)*(example|sample|template|dist|defaults|test)$/i;
// ".env", ".env.local", ".env.production.local" and globs such as ".env*".
const SECRET = /^\.env(\.[\w.*?[\]{},-]+|[*?[{][\w.*?[\]{},-]*)?$/i;
// A text literal in a piece of code. Between backticks only with ${...}: `.env` alone is Markdown.
const LITERAL = /"([^"\s]*)"|'([^'\s]*)'|`([^`\s]*\$\{[^`]*)`/g;

function isSecretEnv(file) {
  const base = String(file || '').replace(/\\/g, '/').split('/').pop();
  return SECRET.test(base) && !FREE.test(base);
}

function codeNamesEnv(code) {
  return [...String(code).matchAll(LITERAL)].some(m => isSecretEnv(m[1] ?? m[2] ?? m[3]));
}

/** An argument that points to a secret env file: "x/.env", "--file=.env", "@.env", "HEAD:.env". */
function argIsEnv(arg) {
  if (/^:(!|\^|\(exclude\))/.test(arg) || /^--?(exclude|ignore)/i.test(arg) || /^!/.test(arg)) return false;
  return isSecretEnv(arg) || isSecretEnv(arg.replace(/^.*[=:@]/, ''));
}

/** Splits a command line into simple commands: [{ args, redirects: [{ op, file }] }]. */
function parse(command, powershell) {
  const out = [];
  let args = [], redirects = [], token = null, pending = null;
  const escape = powershell ? '`' : '\\';
  const endToken = () => {
    if (token === null) return;
    if (pending) { redirects.push({ op: pending, file: token }); pending = null; } else args.push(token);
    token = null;
  };
  const endCommand = () => {
    endToken();
    if (args.length || redirects.length) out.push({ args, redirects });
    args = []; redirects = []; pending = null;
  };
  let quote = null;
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === escape && quote === '"' && i + 1 < command.length) token += command[++i];
      else token += c;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; token ??= ''; continue; }
    if (c === escape && i + 1 < command.length) {
      const next = command[++i];
      if (next === '\r' && command[i + 1] === '\n') i++;
      else if (next !== '\n') token = (token ?? '') + next;
      continue;
    }
    if (c === '>' || c === '<') {
      if (token !== null && /^[\d&*]$/.test(token)) token = null;
      endToken();
      let op = c;
      while (command[i + 1] === c) { op += c; i++; }
      if (command[i + 1] === '&') { i++; while (/[\d-]/.test(command[i + 1] || '')) i++; continue; }
      if (command[i + 1] === '|') i++;
      pending = op;
      continue;
    }
    if (c === '&' && command[i + 1] === '>') continue;
    if (/[;|&\n(){}]/.test(c) && !((c === '{' || c === '}') && token !== null)) { endCommand(); continue; }
    if (/\s/.test(c)) { endToken(); continue; }
    token = (token ?? '') + c;
  }
  endCommand();
  return out;
}

const WRAPPERS = /^(sudo|time|command|exec|nohup|env|npx|cross-env|then|do|else|if|while|until|!)$/;
const ASSIGNMENT = /^\$?[A-Za-z_]\w*=/;
// Commands that print their arguments, not the content of a file.
const TEXT = /^(echo|printf|write-output|write-host)$/;
// Commands that say whether the file is there, or create it empty.
const METADATA = /^(ls|dir|gci|get-childitem|get-item|stat|test|\[|\[\[|test-path|resolve-path|touch|chmod|basename|dirname|realpath|du|find)$/;
const SEARCH = /^(grep|egrep|fgrep|rg|findstr|select-string|sls)$/;
const INTERPRETER = /^(node|bun|deno|tsx|ts-node|python[\d.]*|py|ruby|perl|php|bash|sh|zsh|pwsh|powershell|cmd|eval|iex|invoke-expression)$/;
const SHELL = /^(bash|sh|zsh|pwsh|powershell|cmd|eval|iex|invoke-expression)$/;
const INLINE = /^(-e|-p|-pe|-c|-r|-lc|--eval|--print|-command|-encodedcommand|\/c|eval)$/i;
const ENV_FILE_OPTION = /^--?env-file(-if-exists)?(=|$)/;

function exists(file, root) {
  if (/[*?[{]/.test(file)) return true;
  try { return fs.existsSync(path.resolve(root, file)); } catch { return true; }
}

function holdsEnv(dir, root) {
  try { return fs.readdirSync(path.resolve(root, dir)).some(isSecretEnv); } catch { return false; }
}

/** Splits the arguments of a search into options and places to search, leaving the pattern out. */
function searchArgs(name, args) {
  const options = [], places = [];
  let patternSeen = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^(-e|--regexp|-pattern)$/i.test(a)) { patternSeen = true; i++; continue; }
    if (/^(-path|-literalpath)$/i.test(a)) { places.push(args[++i] || ''); continue; }
    if (/^(-g|--glob|--iglob|--include|--exclude|-include)$/i.test(a)) { options.push(`${a}=${args[++i] || ''}`); continue; }
    if (/^(-A|-B|-C|-m|--max-count|-t|--type)$/.test(a)) { i++; continue; }
    if (/^-/.test(a) || (name === 'findstr' && /^\//.test(a))) { options.push(a); continue; }
    if (!patternSeen) { patternSeen = true; continue; }
    places.push(a);
  }
  return { options, places };
}

function searchShowsEnv(name, args, root) {
  const { options, places } = searchArgs(name, args);
  if (places.some(argIsEnv)) return true;
  if (options.some(o => /^(-g|--i?glob|--?include)=/i.test(o) && isSecretEnv(o.replace(/^[^=]*=/, '')))) return true;
  // A recursive grep reads hidden and ignored files too; ripgrep only when asked to.
  const short = options.filter(o => /^-[A-Za-z]+$/.test(o)).join('');
  const recursive = name === 'rg'
    ? options.some(o => /^(--no-ignore|--hidden|--unrestricted)/.test(o)) || /[u.]/.test(short)
    : /grep$/.test(name) && (/[rR]/.test(short) || options.some(o => /^--(dereference-)?recursive$/.test(o)));
  if (!recursive) return false;
  if (options.some(o => /^(--exclude|-g|--glob)=!?["']?\.env/.test(o) || /^--include=/.test(o))) return false;
  if (/[lcqL]/.test(short)) return false;
  return (places.length ? places : ['.']).some(p => holdsEnv(p, root));
}

function gitShowsEnv(args, root) {
  const sub = args.find(a => !/^-/.test(a)) || '';
  const rest = args.slice(args.indexOf(sub) + 1);
  if (sub === 'grep') return searchShowsEnv('git-grep', rest, root);
  if (!rest.some(argIsEnv)) return false;
  if (/^(check-ignore|ls-files|status|add|commit)$/.test(sub)) return rest.some(a => /^(-p|--patch|-v|--verbose)$/.test(a)) && sub !== 'check-ignore';
  if (sub === 'rm') return !rest.includes('--cached');
  if (sub === 'log') return rest.some(a => /^(-p|-u|--patch.*|-G.*|-S.*|-L.*)$/.test(a));
  return true;
}

function showsEnv({ args, redirects }, root, all, powershell) {
  // Adding a line does not show the others; replacing the file loses them.
  for (const r of redirects) {
    if (!argIsEnv(r.file)) continue;
    if (r.op === '>>' || (r.op === '>' && !exists(r.file, root))) continue;
    return true;
  }
  let i = 0;
  while (i < args.length && (WRAPPERS.test(args[i]) || ASSIGNMENT.test(args[i]))) {
    if (ASSIGNMENT.test(args[i]) && argIsEnv(args[i])) return true;
    i++;
  }
  const name = String(args[i] || '').replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.exe$/, '');
  const rest = args.slice(i + 1);
  // $f = ".env.local"
  if (/^\$\w+$/.test(args[i] || '') && rest[0] === '=') return rest.some(argIsEnv);

  // Left alone by a parenthesis: [IO.File]::ReadAllText(".env").
  if (argIsEnv(args[i] || '')) return true;
  if (TEXT.test(name)) return false;
  if (name === 'git') return gitShowsEnv(rest, root);
  if (SEARCH.test(name)) return searchShowsEnv(name, rest, root);
  if (INTERPRETER.test(name) && (INLINE.test(rest.find(a => INLINE.test(a)) || '') || /^(eval|iex|invoke-expression)$/.test(name))) {
    // Inline code that names the file, or that runs with it loaded: it can print anything.
    return rest.some(a => argIsEnv(a) || codeNamesEnv(a) || (SHELL.test(name) && checkShell(a, root, /^(pwsh|powershell|iex|invoke-expression)$/.test(name))));
  }
  if (!rest.some(argIsEnv)) return false;
  if (/(^|\/)env-names\.js$/.test((rest[0] || '').replace(/\\/g, '/')) && name === 'node') return false;
  if (METADATA.test(name)) {
    if (rest.some(a => /^-(exec|execdir|ok|delete)$/.test(a))) return true;
    return all.some(c => /^(xargs|parallel|foreach-object|%|get-content|gc)$/i.test(c.args[0] || ''));
  }
  if (/^(cp|copy|cpi|copy-item)$/.test(name)) {
    const files = rest.filter(a => !/^-/.test(a));
    const target = files[files.length - 1];
    return files.slice(0, -1).some(argIsEnv) || (exists(target, root) && !rest.some(a => /^(-n|--no-clobber)$/.test(a)));
  }
  // Running a program with the file loaded is the normal use of it.
  const loaded = rest.filter((a, k) => !(ENV_FILE_OPTION.test(a) || ENV_FILE_OPTION.test(rest[k - 1] || '')));
  if (!loaded.some(argIsEnv)) return /^docker(-compose)?$/.test(name) && rest.includes('config');
  return true;
}

const HEREDOC = /^([^\n]*)<<-?\s*(['"]?)(\w+)\2([^\n]*)\n([\s\S]*?)\n\3(?=\r?\n|$)/gm;
const SCRIPT_FILE = /\.([cm]?[jt]s|[jt]sx|py|rb|pl|php|sh|ps1)\b/i;

/** The body of a heredoc: text (a document, a commit message, data) or code that will run. */
function heredocShowsEnv(line, body, root) {
  const segment = line.split(/[;|&]/).pop();
  if (/\bgit commit\b/.test(segment)) return false;
  if (/>/.test(segment) && !SCRIPT_FILE.test(segment)) return false;
  if (/\b(bash|sh|zsh)\b/.test(segment)) return checkShell(body, root, false);
  return codeNamesEnv(body);
}

function checkShell(command, root, powershell) {
  const text = String(command || '');
  for (const m of text.matchAll(HEREDOC)) if (heredocShowsEnv(m[1] + m[4], m[5], root)) return true;
  const plain = text.replace(HEREDOC, '$1$4');
  // What runs inside $(...), <(...) and `...` is a command too.
  const inner = [...plain.matchAll(/[$<]\(([^()]*)\)/g)].map(m => m[1]);
  if (!powershell) inner.push(...[...plain.matchAll(/`([^`]*)`/g)].map(m => m[1]));
  return [plain, ...inner].some(part => {
    const commands = parse(part, powershell);
    return commands.some(c => showsEnv(c, root, commands, powershell));
  });
}

function checkFileTool(tool, ti, root) {
  if (tool === 'Grep') return isSecretEnv(ti.path) || String(ti.glob || '').split(/[\s,]+/).some(g => !g.startsWith('!') && isSecretEnv(g));
  const file = ti.file_path || ti.notebook_path || '';
  if (!isSecretEnv(file)) return false;
  return tool === 'Write' ? exists(file, root) : true;
}

const BLOCKED = {
  exitCode: 2,
  stderr:
    'BLOCKED (ai-dev-kit env-protection): this would show, or replace, the content of an env file with secrets, and a secret value never enters the conversation. ' +
    `To see the variables, which are filled, and the harmless values (ports, flags, local addresses): ${NAMES_COMMAND}. To learn what each one is for, read .env.example. ` +
    'To use a value without showing it, run a script with the file loaded: node --env-file=.env.local <script>. ' +
    'If a value has to change, ask the human to edit the file. Do not try to work around this block.',
};

function run(raw, root = process.env.CLAUDE_PROJECT_DIR || process.cwd()) {
  if (/^off$/i.test(String(process.env.AI_DEV_KIT_ENV_PROTECTION || ''))) return { exitCode: 0 };
  let input = {};
  try { input = raw && raw.trim() ? JSON.parse(raw) : {}; } catch { return { exitCode: 0 }; }
  const tool = input.tool_name || '';
  const ti = input.tool_input || {};
  const hit = tool === 'Bash' || tool === 'PowerShell'
    ? checkShell(ti.command, root, tool === 'PowerShell')
    : checkFileTool(tool, ti, root);
  return hit ? BLOCKED : { exitCode: 0 };
}

module.exports = { run, isSecretEnv };

if (require.main === module) {
  let raw = '';
  let truncated = false;
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', c => {
    if (raw.length + c.length > MAX_STDIN) truncated = true;
    else raw += c;
  });
  process.stdin.on('end', () => {
    // A huge input is a huge file being written, not a command: only its size is unusual.
    const result = truncated ? { exitCode: 0 } : run(raw);
    if (result.stderr) process.stderr.write(result.stderr + '\n');
    process.exit(result.exitCode === 2 ? 2 : 0);
  });
}
