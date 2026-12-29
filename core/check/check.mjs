#!/usr/bin/env node
// ai-dev-kit — one command that says whether the work can be delivered. The same for
// people, for the agent and for the pull request.
//
//   node .claude/check.mjs            run everything (creates .claude/check.json the first time)
//   node .claude/check.mjs --ci       the same, without writing any file
//   node .claude/check.mjs --update   add checks that the project gained since check.json was made
//   node .claude/check.mjs --github   create .github/workflows/check.yml
//   node .claude/check.mjs --setup    install the project's dependencies (used by the workflow)
//   node .claude/check.mjs --accept   PEOPLE ONLY: the problems that exist now stop blocking
//   --steps=<name>,<name>             only these steps of check.json (a CI job of a split gate); add --kit
//                                     for the kit's own checks (rules, secrets, dependencies), which then run alone
//   --ci --twin                       only says whether a commit with the same code already passed in CI
//                                     (same=<sha> in GITHUB_OUTPUT), so a split gate can skip its jobs;
//                                     CHECK_JOB names the job whose success counts (the last job of the gate)
// In check.json, consecutive steps with the same "group" run at the same time; "minutes" (default 20)
// is the time limit of a step.
//
// .claude/check.json        what to run; the team edits it
// .claude/check-known.json  problems that were already there; they do not block. It only shrinks:
//                           what is fixed leaves the list and blocks if it comes back.
// A line that has to look like a secret and is not: put "check:allow-secret" in it.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { readRules, prove } from './rules.mjs';

const CONFIG = '.claude/check.json';
const KNOWN = '.claude/check-known.json';
const WORKFLOW = '.github/workflows/check.yml';

const TEXT = {
  en: {
    Tests: 'Tests', Types: 'Types', Build: 'Build', Lint: 'Lint', Check: 'Checks', secrets: 'Secrets', deps: 'Dependencies', Rules: 'Rules',
    ruleOrphan: 'in the list without a test that has its number', ruleTwice: 'number used twice; renumber one', ruleNew: 'new', ruleChanged: 'changed', ruleWas: 'before', ruleNow: 'now', ruleRemoved: 'removed', ruleFewer: 'lost a test',
    ruleWeak: 'weak test: the code was broken on purpose and it still passed', ruleSurvive: 'can be broken without a rule test noticing', ruleBefore: 'its test passes even without this change', ruleOk: 'tests noticed when the code was broken', ruleUnsure: 'test not proved: nothing in the code to break', ruleTool: 'tests not proved: no known way to run only them (set "ruleTests" in ' + CONFIG + ')', ruleRun: 'tests not proved: they do not run alone in a copy of the project', ruleTests: 'all with a test', ruleNoBase: 'tests not proved: no main branch to compare with (main, master or develop)',
    passed: 'passed', ok: 'no errors', old: 'already there, not blocking', fresh: 'new', failed: 'failed without saying why; its last lines are below',
    noSecret: 'none exposed in what changed', secret: 'possibly exposed', suspect: 'suspicious, please look', noGit: 'not checked: no git repository',
    vulnerable: 'with a known serious vulnerability (warning)', clean: 'no known serious vulnerability', unknownDeps: 'could not be checked now',
    none: 'this project has none', stale: 'cites files that no longer exist; update it', detected: 'new check found in the project; add it with --update',
    good: 'CAN BE DELIVERED', bad: 'CANNOT BE DELIVERED', more: 'more', nothing: 'no check found for this project: write them in ' + CONFIG,
    created: 'created ' + CONFIG, recorded: 'problems that were already there recorded in ' + KNOWN,
    ruleReview: 'to read in the review; nothing to accept',
    twin: 'same code as {sha}, which already passed in CI: nothing to run again', noTwin: 'no commit with the same code passed in CI: everything runs',
    dirty: 'there are changes not committed, so existing problems could not be told from new ones. Commit or set them aside and run again, or a person runs --accept.',
  },
  pt: {
    Tests: 'Testes', Types: 'Tipos', Build: 'Compilação', Lint: 'Lint', Check: 'Verificações', secrets: 'Senhas e chaves', deps: 'Dependências', Rules: 'Regras',
    ruleOrphan: 'está na lista sem nenhum teste com o número dela', ruleTwice: 'número usado duas vezes; renumere uma', ruleNew: 'nova', ruleChanged: 'mudou', ruleWas: 'antes', ruleNow: 'agora', ruleRemoved: 'saiu da lista', ruleFewer: 'perdeu teste',
    ruleWeak: 'teste fraco: o código foi estragado de propósito e ele continuou passando', ruleSurvive: 'pode ser estragado sem nenhum teste de regra perceber', ruleBefore: 'o teste passa até sem esta mudança', ruleOk: 'os testes perceberam quando o código foi estragado', ruleUnsure: 'teste não provado: não havia código para estragar', ruleTool: 'testes não provados: não sei rodar só eles (defina "ruleTests" em ' + CONFIG + ')', ruleRun: 'testes não provados: não rodam sozinhos numa cópia do projeto', ruleTests: 'todas com teste', ruleNoBase: 'testes não provados: não há branch principal para comparar (main, master ou develop)',
    passed: 'passaram', ok: 'sem erro', old: 'antigo(s), não bloqueia(m)', fresh: 'novo(s)', failed: 'falhou sem dizer o motivo; últimas linhas abaixo',
    noSecret: 'nenhuma exposta no que mudou', secret: 'possivelmente exposta(s)', suspect: 'suspeita(s), confira', noGit: 'não verificado: sem repositório git',
    vulnerable: 'com falha grave conhecida (aviso)', clean: 'nenhuma falha grave conhecida', unknownDeps: 'não foi possível verificar agora',
    none: 'não existe neste projeto', stale: 'cita arquivos que não existem mais; atualize', detected: 'verificação nova no projeto; inclua com --update',
    good: 'PODE ENTREGAR', bad: 'NÃO PODE ENTREGAR', more: 'a mais', nothing: 'nenhuma verificação encontrada: escreva em ' + CONFIG,
    created: CONFIG + ' criado', recorded: 'problemas que já existiam registrados em ' + KNOWN,
    ruleReview: 'para ler na revisão; não há nada a aceitar',
    twin: 'mesmo código de {sha}, que já passou no CI: nada para rodar de novo', noTwin: 'nenhum commit com o mesmo código passou no CI: tudo roda',
    dirty: 'há alterações sem commit, então não dá para separar os problemas antigos dos novos. Faça commit ou guarde-as e rode de novo, ou uma pessoa roda --accept.',
  },
};

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw new Error(`${f}: ${e.message}`); } };
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const git = (root, ...a) => {
  try { return execFileSync('git', ['-C', root, '-c', 'core.quotepath=off', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 512 * 1024 * 1024 }).replace(/\s+$/, ''); }
  catch { return null; }
};

// ---------------------------------------------------------------- what to run

const SKIP = /^(\.claude|\.git|node_modules|vendor|dist|build|bin|obj|\.next|\.worktrees|\.venv|venv|target|packages)$/;
function list(root, depth = 6, dir = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const p = dir ? `${dir}/${e.name}` : e.name;
    if (!e.isDirectory()) out.push(p);
    else if (depth > 1 && !SKIP.test(e.name)) out.push(...list(root, depth - 1, p));
  }
  return out;
}

/** Commands of the project, deduced from its files. */
export function detect(root) {
  const files = list(root);
  const steps = [], setup = [], deps = [], uses = {};
  const add = (kind, run, dir) => steps.push({ kind, run, dir });
  const dirOf = f => path.posix.dirname(f);
  const inside = (dir, parent) => parent === '.' || dir === parent || dir.startsWith(`${parent}/`);

  // Node: the outermost package.json of each tree that has scripts or is the only one.
  const pkgs = files.filter(f => path.posix.basename(f) === 'package.json').sort((a, b) => a.split('/').length - b.split('/').length);
  const taken = [];
  for (const f of pkgs) {
    const dir = dirOf(f);
    // Inside another one, only if it is installed by itself.
    const own = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'].some(l => fs.existsSync(path.join(root, dir, l)));
    if (taken.some(t => inside(dir, t)) && !own) continue;
    const pkg = readJson(path.join(root, f)) || {};
    const s = pkg.scripts || {};
    const tsconfig = fs.existsSync(path.join(root, dir, 'tsconfig.json'));
    const before = steps.length;
    const has = x => fs.existsSync(path.join(root, dir, x));
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : 'npm';
    const npx = pm === 'npm' ? 'npx --no-install' : `${pm} exec`;
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    if (s.check) add('Check', `${pm} run check`, dir); // the project already has one command
    else {
      if (s.test && !/no test specified/.test(s.test)) add('Tests', `${pm} run test`, dir);
      const types = ['typecheck', 'type-check', 'check-types', 'types'].find(x => s[x]);
      if (types) add('Types', `${pm} run ${types}`, dir);
      else if (tsconfig && all.typescript) {
        const next = Number(/(\d+)/.exec(all.next || '')?.[1] || 0);
        add('Types', `${next >= 16 ? `${npx} next typegen && ` : ''}${npx} tsc --noEmit${fs.existsSync(path.join(root, dir, 'tsconfig.app.json')) ? ' -p tsconfig.app.json' : ''}`, dir);
      }
      if (s.lint) add('Lint', `${pm} run lint`, dir);
      if (s.build && !types && !tsconfig) add('Build', `${pm} run build`, dir);
    }
    if (steps.length === before) continue;
    taken.push(dir);
    uses.node = true;
    if (pm !== 'npm') uses[pm] = true;
    const lock = has('package-lock.json') || has('pnpm-lock.yaml') || has('yarn.lock');
    setup.push({ run: pm === 'npm' ? (lock ? 'npm ci' : 'npm install') : `${pm} install --frozen-lockfile`, dir });
    if (has('package-lock.json')) deps.push({ kind: 'npm', run: 'npm audit --omit=dev --json', dir });
  }

  // .NET
  const projects = files.filter(f => /\.(cs|fs|vb)proj$/.test(f));
  const solutions = files.filter(f => /\.slnx?$/.test(f));
  const roots = solutions.length ? solutions.slice(0, 3) : projects.filter(f => !/test/i.test(f)).slice(0, 1).concat(projects.filter(f => /test/i.test(f)));
  if (roots.length) {
    const src = [...projects, ...files.filter(f => /Directory\.(Build|Packages)\.props$/.test(f))].map(f => read(path.join(root, f))).join('\n');
    const tests = /Microsoft\.NET\.Test\.Sdk|MSTest\.Sdk|xunit|nunit/i.test(src);
    uses.dotnet = true;
    if (/<TargetFrameworks?>[^<]*(net4\d|-windows)/.test(src)) uses.windows = true;
    for (const f of roots) {
      const name = path.posix.basename(f), dir = dirOf(f);
      add('Build', `dotnet build "${name}" --nologo`, dir);
      if (tests && (/\.slnx?$/.test(f) || /test/i.test(f))) add('Tests', `dotnet test "${name}" --nologo --no-build`, dir);
      setup.push({ run: `dotnet restore "${name}"`, dir });
      deps.push({ kind: 'dotnet', run: `dotnet list "${name}" package --vulnerable --include-transitive`, dir });
    }
  }

  // Others, at the root only
  const at = f => files.includes(f);
  if (at('pyproject.toml') || at('requirements.txt')) {
    const py = read(path.join(root, 'pyproject.toml')) + read(path.join(root, 'requirements.txt')) + read(path.join(root, 'requirements-dev.txt'));
    uses.python = true;
    if (/pytest/.test(py)) add('Tests', 'python -m pytest -q', '.');
    if (/mypy/.test(py)) add('Types', 'python -m mypy .', '.');
    if (/ruff/.test(py)) add('Lint', 'python -m ruff check . --output-format concise', '.');
    for (const r of ['requirements.txt', 'requirements-dev.txt']) if (at(r)) setup.push({ run: `python -m pip install -r ${r}`, dir: '.' });
    if (!at('requirements.txt')) setup.push({ run: 'python -m pip install .', dir: '.' });
  }
  if (at('go.mod')) { uses.go = true; add('Build', 'go vet ./...', '.'); add('Tests', 'go test ./...', '.'); }
  if (at('pom.xml')) { uses.java = true; add('Tests', 'mvn -B -q verify', '.'); }
  else if (at('build.gradle') || at('build.gradle.kts')) { uses.java = true; add('Tests', `${at('gradlew') ? (process.platform === 'win32' ? 'gradlew.bat' : 'sh gradlew') : 'gradle'} check`, '.'); }

  // A "check" at the root is the project's own single command: nothing beside it.
  const single = steps.find(s => s.kind === 'Check' && s.dir === '.');
  return { steps: single ? [single] : steps, setup, deps, uses };
}

// ---------------------------------------------------------------- what failed

// eslint-disable-next-line no-control-regex
const plain = s => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '');

/**
 * Problems in the output of any tool, as { key, at }. The key has no line number, so that
 * moving code around does not turn an old problem into a new one.
 */
export function problems(output, root = '') {
  const errors = new Map(), warnings = new Map();
  const base = root.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();
  const rel = f => {
    f = f.trim().replace(/\\/g, '/');
    return base && f.toLowerCase().startsWith(`${base}/`) ? f.slice(base.length + 1) : f;
  };
  const put = (file, line, msg, warn) => {
    msg = msg.replace(/\s+\[[^\]]*proj(::[^\]]*)?\]$/, '').replace(/\s+/g, ' ').trim();
    const key = file ? `${rel(file)}: ${msg}` : msg;
    (warn ? warnings : errors).set(`${key}@${line}`, key);
  };
  let header = '', m;
  for (const l of plain(output).split('\n')) {
    // tsc, msbuild: path(12,3): error TS1234: message
    if ((m = /^\s*(\S.*?)\((\d+),\d+\): (error|warning) (.*)$/.exec(l))) put(m[1], m[2], m[4], m[3] === 'warning');
    // tsc --pretty: path:12:3 - error TS1234: message
    else if ((m = /^(\S.*?):(\d+):\d+ - (error|warning) (.*)$/.exec(l))) put(m[1], m[2], m[4], m[3] === 'warning');
    // msbuild without a position: path : error NU1101: message
    else if ((m = /^\s*(\S.*?)\s?: (error) ([A-Z]+\d+: .*)$/.exec(l))) put(m[1], 0, m[3]);
    // eslint: "  12:3  error  message  rule", under a line with the path
    else if ((m = /^\s+(\d+):(\d+)\s+(error|warning)\s+(.*)$/.exec(l))) put(header, `${m[1]}:${m[2]}`, m[4], m[3] === 'warning');
    // tests: vitest and jest, dotnet, pytest, go, node --test
    else if ((m = /^\s*FAIL\s+(\S.*)$/.exec(l))) put('', 0, `FAIL ${m[1].replace(/\s*\(?[\d.]+ ?m?s\)?$/, '')}`);
    else if ((m = /^\s*● (.*›.*)$/.exec(l))) put('', 0, `FAIL ${m[1]}`);
    else if ((m = /^\s*Failed (\S.*?) \[[^\]]*\]\s*$/.exec(l))) put('', 0, `FAIL ${m[1]}`);
    else if ((m = /^(?:FAILED|ERROR) (\S+(?:::\S+|\.py))/.exec(l))) put('', 0, `FAIL ${m[1]}`);
    else if ((m = /^\s*--- FAIL: (\S+)/.exec(l))) put('', 0, `FAIL ${m[1]}`);
    else if ((m = /^\s*(?:not ok \d+ - |✖ )(?!failing tests|\d+ problems? \()(.*?)(?: \([\d.]+ms\))?$/.exec(l)) && m[1]) put('', 0, `FAIL ${m[1]}`);
    // ruff, mypy, go, compilers: path:12:3: message
    else if ((m = /^((?:[A-Za-z]:)?[^\s:][^:]*\.\w+):(\d+):(?:\d+:)? (.*)$/.exec(l))) { if (!/^note:/.test(m[3])) put(m[1], m[2], m[3], /^warning/.test(m[3])); }
    else if (/^\S.*[\\/].*\.\w+$/.test(l)) header = l;
  }
  // Warnings count only when nothing else explains the failure (zero-warning projects).
  return [...(errors.size ? errors : warnings).values()];
}

const count = keys => { const c = {}; for (const k of keys) c[k] = (c[k] || 0) + 1; return c; };

/** Splits what failed now into new and already known; "known" only shrinks. */
export function compare(keys, known = {}) {
  const now = count(keys), fresh = [], left = {};
  let old = 0;
  for (const [k, n] of Object.entries(now)) {
    const kept = Math.min(n, known[k] || 0);
    if (kept) { left[k] = kept; old += kept; }
    for (let i = kept; i < n; i++) fresh.push(k);
  }
  return { fresh, old, left };
}

/** Number of tests that passed, when the tool says it. */
export function passed(output) {
  const o = plain(output);
  let m;
  if ((m = /^\s*Tests:?\s.*?(\d+) passed/m.exec(o))) return Number(m[1]);          // vitest, jest
  const net = [...o.matchAll(/\bPassed:\s+(\d+)|^\s*succeeded: (\d+)/gm)];           // dotnet, one per project
  if (net.length) return net.reduce((t, x) => t + Number(x[1] || x[2]), 0);
  if ((m = /^(?:# |ℹ )pass (\d+)/m.exec(o))) return Number(m[1]);                   // node --test
  if ((m = /(\d+) passed.* in [\d.]+s/.exec(o))) return Number(m[1]);               // pytest
  return null;
}

// ---------------------------------------------------------------- documents

/** Files that a document cites in backticks or links and that do not exist. */
export function staleRefs(text, exists) {
  const refs = [...text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/`([^`\n]+)`|\]\(([^)\s#]+)/g)].map(m => (m[1] || m[2]).trim().replace(/^\.\//, '').replace(/(:\d+(-\d+)?|#.*)$/, ''));
  // Only what is certainly a path of the project: a folder and an extension, no spaces or patterns.
  return [...new Set(refs)].filter(r => /^[\w@().[\]-]+(\/[\w@().[\]-]+)*\/[\w@().[\]-]+\.[a-z]\w{0,6}$/i.test(r) && !/^(node_modules|dist|bin|obj|\.next|https?)\b/.test(r) && !exists(r));
}

// ---------------------------------------------------------------- secrets

const SECRETS = [
  ['AWS key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})/],
  ['GitLab token', /\bglpat-[A-Za-z0-9_-]{20,}/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{20,}/],
  ['Google key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Stripe key', /\b[sr]k_live_[0-9a-zA-Z]{20,}/],
  ['Anthropic or OpenAI key', /\bsk-(?:ant-|proj-|svcacct-)[A-Za-z0-9_-]{20,}/],
  ['npm token', /\bnpm_[A-Za-z0-9]{36}\b/],
  ['SendGrid key', /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{30,}/],
  ['Azure key', /\bAccountKey=[A-Za-z0-9+/]{60,}={0,2}/],
  ['private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
];
const SUSPECT = /\b\w*(?:passw(?:or)?d|pwd|senha|secret|segredo|api_?key|access_?token|auth_?token|client_?secret)\w*["']?\s*(?:=>|[:=])\s*["']([^"'\s]{8,})["']/i;
const CONNECTION = /\b(?:password|pwd)=([^;"'\s]{4,});/i;
const PLACEHOLDER = /^[<{$%[]|^(?:x+|\*+|\.+)$|example|exemplo|change|troque|your|sua?[-_]|test|fake|dummy|placeholder|process\.env|localhost/i;
const ENV_FILE = /(^|\/)\.env(\.([\w-]+\.)?local)?$/;
const NO_SUSPECT = /(^|\/)(tests?|specs?|__tests__|e2e|fixtures?)\/|[._-](test|spec)s?\.\w+$|tests?\.cs$|(package-lock\.json|\.lock|lock\.ya?ml|\.md)$|(^|\/)\.env\.(example|sample|template|dist|test)$/i;

/** Classifies an added line: 'block', 'suspect' or null. Never returns the value. */
export function secretIn(file, line) {
  if (/check:allow-secret/.test(line) || line.length > 5000) return null;
  for (const [what, re] of SECRETS) if (re.test(line)) return { level: 'block', what };
  if (NO_SUSPECT.test(file)) return null;
  const m = SUSPECT.exec(line) || CONNECTION.exec(line);
  return m && !PLACEHOLDER.test(m[1]) ? { level: 'suspect', what: 'password or key written in the code' } : null;
}

/** Added lines of a "git log -p" or "git diff" output. */
export function addedLines(patch) {
  const out = [];
  let file = '', n = 0, hunk = false;
  for (const l of patch.split('\n')) {
    let m;
    if (/^diff --git /.test(l)) { hunk = false; file = ''; }
    else if (!hunk && (m = /^\+\+\+ (?:b\/)?(.*?)\t?$/.exec(l))) file = m[1];
    else if ((m = /^@@ -\S+ \+(\d+)/.exec(l))) { n = Number(m[1]); hunk = true; }
    else if (hunk && l[0] === '+') out.push({ file, n: n++, text: l.slice(1) });
    else if (hunk && l[0] === ' ') n++;
    else if (hunk && l[0] !== '-' && l[0] !== '\\') hunk = false;
  }
  return out;
}

export function baseRef(root) {
  const ok = r => r && git(root, 'rev-parse', '--verify', '-q', `${r}^{commit}`) !== null;
  const pr = process.env.GITHUB_BASE_REF;
  if (pr) return ok(`origin/${pr}`) ? `origin/${pr}` : null;
  const branch = git(root, 'branch', '--show-current');
  const def = (git(root, 'symbolic-ref', '-q', '--short', 'refs/remotes/origin/HEAD') || '').replace(/^origin\//, '');
  // A feature branch, here or pushed to CI, is compared with the branch it will merge into.
  let integration = null;
  try { integration = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'prd_progress.json'), 'utf8')).integration_branch || null; } catch { /* no PRD */ }
  if (integration && branch && ![integration, def, 'main', 'master', 'trunk'].includes(branch)) {
    for (const r of [`origin/${integration}`, integration]) if (ok(r)) return r;
  }
  const before = process.env.CHECK_BEFORE; // push to a long-lived branch
  if (before) return ok(before) ? before : ok('HEAD~1') ? 'HEAD~1' : null;
  for (const b of [def, 'main', 'master', 'develop', 'trunk'].filter(Boolean)) {
    for (const r of [`origin/${b}`, b]) if (ok(r) && !(r === branch)) return r;
    if (b === branch) return 'HEAD';
  }
  return null;
}

/** Secrets in what changed: commits of the branch (even if removed later), and files not committed. */
export function scanSecrets(root) {
  if (git(root, 'rev-parse', '--git-dir') === null) return null;
  const hasHead = git(root, 'rev-parse', '-q', '--verify', 'HEAD') !== null;
  const opts = ['--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', '-U0', '--relative'];
  const patches = [], added = [];
  if (hasHead) {
    const base = baseRef(root);
    // No base to compare with (a repository with a single unusual branch): everything counts.
    const range = base ? `${base}..HEAD` : 'HEAD';
    patches.push(git(root, 'log', '-p', '--no-merges', '--format=', ...opts, range));
    // What a merge commit itself brought in.
    if (base && base !== 'HEAD') patches.push(git(root, 'diff', ...opts, `${base}...HEAD`));
    patches.push(git(root, 'diff', ...opts, 'HEAD'));
    if (patches.includes(null)) throw new Error('git could not show what changed');
    // One push per line: spreading a large branch's lines into one call overflows the stack.
    for (const line of patches.flatMap(addedLines)) added.push(line);
  }
  const untracked = (git(root, 'ls-files', '-o', ...(hasHead ? [] : ['-c']), '--exclude-standard', '-z') || '').split('\0').filter(Boolean);
  for (const f of untracked) {
    try {
      const p = path.join(root, f);
      if (fs.statSync(p).size > 2e6) continue;
      const text = fs.readFileSync(p, 'utf8');
      if (text.includes('\0')) continue;
      text.split('\n').forEach((t, i) => added.push({ file: f, n: i + 1, text: t }));
      if (!text) added.push({ file: f, n: 1, text: '' });
    } catch { /* gone or unreadable */ }
  }
  const found = new Map();
  for (const { file, n, text } of added) {
    if (file === '/dev/null' || file.startsWith('.claude/skills/')) continue;
    if (ENV_FILE.test(file)) { found.set(`${file}:env`, { level: 'block', what: '.env file going to git', at: file }); continue; }
    const s = secretIn(file, text);
    if (s) found.set(`${file}:${s.what}:${text.trim()}`, { ...s, at: `${file}:${n}` });
  }
  return [...found.values()];
}

// ---------------------------------------------------------------- running

// Some tools on Windows break with a lower case drive letter (the VS Code terminal uses one).
const drive = cwd => cwd.replace(/^[a-z]:/, d => d.toUpperCase());
const shellEnv = () => ({ ...process.env, CI: process.env.CI || '1', NO_COLOR: '1', FORCE_COLOR: '0', DOTNET_CLI_UI_LANGUAGE: 'en', VSLANG: '1033',
  // .NET leaves build servers running that hold the output open: the check would wait for them.
  MSBUILDDISABLENODEREUSE: '1', DOTNET_CLI_USE_MSBUILD_SERVER: '0', UseSharedCompilation: 'false' });

function shell(run, cwd, quiet, minutes = 20) {
  const r = spawnSync(run, {
    shell: true, cwd: drive(cwd), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: Math.round(Math.max(1, minutes) * 60000),
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'inherit', 'inherit'], env: shellEnv(),
  });
  return { code: r.status ?? 1, out: r.stdout || '', all: `${r.stdout || ''}\n${r.stderr || ''}${r.error ? `\n${r.error.message}` : ''}` };
}

/** The same as shell(), quiet, without blocking: for the steps of a group, which run at the same time. */
function shellAsync(run, cwd, minutes = 20) {
  return new Promise(resolve => {
    const c = spawn(run, { shell: true, cwd: drive(cwd), stdio: ['ignore', 'pipe', 'pipe'], env: shellEnv() });
    let so = '', se = '';
    c.stdout.on('data', d => { so += d; });
    c.stderr.on('data', d => { se += d; });
    const timer = setTimeout(() => { se += `\ntimed out after ${minutes} min`; c.kill(); }, Math.round(Math.max(1, minutes) * 60000));
    c.on('error', e => { se += `\n${e.message}`; });
    c.on('close', code => { clearTimeout(timer); resolve({ code: code ?? 1, out: so, all: `${so}\n${se}` }); });
  });
}

/** Runs the steps in order; consecutive steps with the same "group" run at the same time. Results keep the order. */
export async function runSteps(steps, root) {
  const out = [];
  for (let i = 0; i < steps.length;) {
    let j = i + 1;
    while (steps[i].group && j < steps.length && steps[j].group === steps[i].group) j++;
    const batch = steps.slice(i, j);
    const dir = s => path.join(root, s.dir || '.');
    const rs = batch.length === 1 ? [shell(batch[0].run, dir(batch[0]), true, batch[0].minutes)]
      : await Promise.all(batch.map(s => shellAsync(s.run, dir(s), s.minutes)));
    batch.forEach((s, k) => out.push([s, rs[k]]));
    i = j;
  }
  return out;
}

/** Packages with a known serious vulnerability, or null when it could not be found out. */
export function vulnerable(kind, { code, out }) {
  if (kind === 'npm') {
    try { const v = JSON.parse(out).metadata.vulnerabilities; return v.high + v.critical; } catch { return null; }
  }
  if (code) return null;
  return new Set([...out.matchAll(/^\s+> (\S+).*\b(?:High|Critical)\b/gm)].map(m => m[1])).size;
}

// Files in docs/ that a check reads (business rules, architecture references): a change to them is not only a document.
const READ_DOCS = ['docs/rules.md', 'docs/plan.md', 'docs/architecture.md'];
/** Only documents changed (docs/, the Markdown files at the root): there is nothing new for the checks to run. */
export const onlyDocs = files => files.every(f => (/^docs\//.test(f) || /^[^/]+\.md$/i.test(f)) && !READ_DOCS.includes(f));

/** Commits with the same code as HEAD that CI may already have checked: the branch head of a merge (and the commit
 *  before it, when the last push only closed the documents), the commit before, the commit before the push. */
export function twins(root, before) {
  const head = git(root, 'rev-parse', 'HEAD');
  const sha = r => git(root, 'rev-parse', '-q', '--verify', r + '^{commit}');
  const all = [sha('HEAD^2'), sha('HEAD^2^'), sha('HEAD^'), before && !/^0+$/.test(before) ? sha(before) : null];
  return [...new Set(all)].filter(s => {
    if (!s || s === head) return false;
    const d = git(root, 'diff', '--name-only', s, 'HEAD');
    return d !== null && onlyDocs(d.split('\n').filter(Boolean));
  });
}

/** In GitHub Actions: a commit with the same code whose job of this name (CHECK_JOB, else this job) already passed. Needs GH_TOKEN and the
 *  permission checks: read; without them, or on any error, nothing is reused and everything runs. */
function greenTwin(root) {
  const { GITHUB_ACTIONS, GITHUB_REPOSITORY: repo, CHECK_BEFORE } = process.env;
  const job = process.env.CHECK_JOB || process.env.GITHUB_JOB;
  if (GITHUB_ACTIONS !== 'true' || !repo || !job || !process.env.GH_TOKEN) return null;
  for (const sha of twins(root, CHECK_BEFORE)) {
    let runs;
    try { runs = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/commits/${sha}/check-runs?per_page=100`], { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] })).check_runs || []; }
    catch { return null; }
    if (runs.some(r => r.conclusion === 'success' && (r.name === job || r.name.endsWith(` / ${job}`)))) return sha;
  }
  return null;
}

/** What the project's CI misses of project-base checklist item 18. The workflows belong to the project, so the
 *  installer only says it; it never rewrites them. */
export function ciAdvice(root) {
  const dir = path.join(root, '.github', 'workflows');
  let files = [];
  try { files = fs.readdirSync(dir).filter(f => /\.ya?ml$/.test(f)); } catch { return []; }
  if (!files.length) return [];
  const text = Object.fromEntries(files.map(f => [f, read(path.join(dir, f))]));
  const gates = files.filter(f => /check\.mjs --ci/.test(text[f]));
  const out = [];
  if (!gates.length) return ['CI does not run the kit check (node .claude/check.mjs --ci): see project-base checklist, item 18'];
  if (!files.some(f => /\bpush:[\s\S]*?branches:[^\n]*["']f\*["']|\bpush:[\s\S]*?branches:\s*\n\s*-\s*["']?f\*/.test(text[f])))
    out.push('CI does not run on feature branch pushes (f*): what fails only there shows after the human check. See project-base checklist, item 18');
  const callers = files.filter(f => gates.some(g => text[f].includes(`./.github/workflows/${g}`)));
  const noToken = gates.filter(f => !/GH_TOKEN/.test(text[f]));
  const noPerm = [...callers, ...gates.filter(f => /^permissions:/m.test(text[f]))].filter(f => !/checks:\s*read/.test(text[f]));
  if (noToken.length || noPerm.length)
    out.push(`CI tests again code that already passed (the pull request of a tested branch, the merge of an up-to-date one): ${[...noToken.map(f => `${f} needs GH_TOKEN: \${{ github.token }} on the check.mjs step`), ...[...new Set(noPerm)].map(f => `${f} needs the permission checks: read`)].join('; ')}. See project-base checklist, item 18`);
  return out;
}

function workflow(root, config) {
  const { uses } = detect(root);
  const branch = (git(root, 'symbolic-ref', '-q', '--short', 'refs/remotes/origin/HEAD') || '').replace(/^origin\//, '')
    || ['main', 'master', 'develop'].find(b => git(root, 'rev-parse', '--verify', '-q', `refs/heads/${b}`) !== null) || 'main';
  const nvm = ['.nvmrc', '.node-version'].find(f => fs.existsSync(path.join(root, f)));
  const y = [
    '# Created by ai-dev-kit. Runs the same command that people run: node .claude/check.mjs',
    'name: check', '', 'on:', '  pull_request:', '  push:', `    branches: [${JSON.stringify(branch)}, "f*"]`, '', 'concurrency:', '  group: check-${{ github.ref }}', '  cancel-in-progress: true', '',
    'permissions:', '  contents: read', '  checks: read', '',
    'jobs:', '  check:', '    name: check', `    runs-on: ${uses.windows ? 'windows-latest' : 'ubuntu-latest'}`, '    timeout-minutes: 30', '    steps:',
    '      - uses: actions/checkout@v7', '        with:', '          fetch-depth: 0', '          persist-credentials: false',
    '      - uses: actions/setup-node@v7', '        with:', nvm ? `          node-version-file: ${nvm}` : '          node-version: lts/*',
  ];
  if (uses.pnpm || uses.yarn) y.push('      - run: npm install -g corepack && corepack enable');
  if (uses.dotnet) {
    const global = list(root).find(f => /(^|\/)global\.json$/.test(f) && /"sdk"/.test(read(path.join(root, f))));
    const versions = new Set(list(root).filter(f => /\.(cs|fs|vb)proj$|Directory\.Build\.props$/.test(f)).flatMap(f => [...read(path.join(root, f)).matchAll(/\bnet(\d+\.\d+)\b/g)].map(m => m[1])).filter(v => Number(v) >= 5));
    y.push('      - uses: actions/setup-dotnet@v6');
    if (global) y.push('        with:', `          global-json-file: ${global}`);
    else if (versions.size) y.push('        with:', '          dotnet-version: |', ...[...versions].map(v => `            ${v}.x`));
  }
  if (uses.python) y.push('      - uses: actions/setup-python@v7', '        with:', "          python-version: '3.x'");
  if (uses.go) y.push('      - uses: actions/setup-go@v7', '        with:', '          go-version-file: go.mod');
  if (uses.java) y.push('      - uses: actions/setup-java@v6', '        with:', '          distribution: temurin', "          java-version: '21'");
  if (config.setup?.length) y.push('      - run: node .claude/check.mjs --setup');
  y.push('      - run: node .claude/check.mjs --ci', '        env:', '          CHECK_BEFORE: ${{ github.event.before }}', '          GH_TOKEN: ${{ github.token }}', '');
  return y.join('\n');
}

async function main(args) {
  const here = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const root = path.resolve(git(here, 'rev-parse', '--show-toplevel') || here);
  const ci = args.includes('--ci');
  const at = f => path.join(root, f);
  const save = (f, o) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), JSON.stringify(o, null, 2) + '\n'); };

  let config = readJson(at(CONFIG));
  const t = TEXT[config?.language || (Intl.DateTimeFormat().resolvedOptions().locale.startsWith('pt') ? 'pt' : 'en')] || TEXT.en;
  const found = detect(root);
  const named = found.steps.map(s => ({ name: t[s.kind] + (s.dir === '.' ? '' : ` (${s.dir})`), run: s.run, dir: s.dir }));
  const isNew = !config;
  config ??= { language: t === TEXT.pt ? 'pt' : 'en', steps: named, setup: found.setup, dependencies: found.deps };
  if (isNew && !ci && config.steps.length) { save(CONFIG, config); console.log(t.created); }

  // The team may split the project's own "check" script into its parts: the parts cover it.
  const script = (dir, run) => {
    const name = /^(?:npm|pnpm|yarn) run (\S+)$/.exec(run)?.[1];
    if (!name) return { name: null, body: null };
    try { return { name, body: JSON.parse(read(path.join(root, dir || '.', 'package.json'))).scripts?.[name] ?? null }; } catch { return { name, body: null }; }
  };
  const coveredByParts = s => {
    const { body } = script(s.dir, s.run);
    if (!body) return false;
    const parts = config.steps.filter(c => (c.dir || '.') === (s.dir || '.')).map(c => script(c.dir, c.run).name).filter(Boolean);
    return parts.length > 0 && parts.every(p => body.split(/\s*(?:&&|;|\|\|)\s*/).some(cmd => new RegExp(`^(?:npm|pnpm|yarn) run ${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`).test(cmd.trim())));
  };
  const has = s => config.steps.some(c => c.run === s.run && c.dir === s.dir) || (config.ignored || []).includes(s.run) || coveredByParts(s);
  // Same kind of check, same folder, written in another way by the team: not missing.
  const extra = named.filter(s => !has(s) && !config.steps.some(c => c.name === s.name));
  if (args.includes('--update')) {
    config.steps.push(...extra.splice(0));
    for (const [k, list2] of [['setup', found.setup], ['dependencies', found.deps]]) {
      config[k] ??= [];
      for (const x of list2) if (!config[k].some(c => c.run === x.run && c.dir === x.dir)) config[k].push(x);
    }
    save(CONFIG, config);
  }
  if (args.includes('--github')) {
    if (fs.existsSync(at(WORKFLOW))) { console.log(`${WORKFLOW} already exists`); return 1; }
    fs.mkdirSync(path.dirname(at(WORKFLOW)), { recursive: true });
    fs.writeFileSync(at(WORKFLOW), workflow(root, config));
    console.log(`created ${WORKFLOW}\nIt only blocks the merge after an administrator requires it, once it has run one time: GitHub > Settings > Rules > Rulesets > New branch ruleset > target the default branch > Require status checks to pass > add "check".`);
    return 0;
  }
  if (args.includes('--setup')) {
    for (const s of config.setup || []) { const r = shell(s.run, path.join(root, s.dir || '.'), false); if (r.code) return r.code; }
    return 0;
  }
  if (ci) {
    const twin = greenTwin(root);
    if (args.includes('--twin')) {
      if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `same=${twin || ''}\n`);
      console.log(twin ? t.twin.replace('{sha}', twin.slice(0, 7)) : t.noTwin);
      return 0;
    }
    if (twin) { console.log(t.twin.replace('{sha}', twin.slice(0, 7))); return 0; }
  }
  const only = args.find(a => a.startsWith('--steps='))?.slice(8);
  const names = (only || '').split(',').map(x => x.trim()).filter(Boolean);
  const steps = only === undefined ? config.steps : config.steps.filter(s => names.includes(s.name));
  const missing = names.filter(n => !config.steps.some(s => s.name === n));
  if (missing.length) { console.error(`check: no step named ${missing.join(', ')} in ${CONFIG}`); return 1; }
  const kitChecks = only === undefined || args.includes('--kit');

  const lines = [];
  const say = (mark, name, text, details = []) => {
    lines.push([mark, name, text]);
    for (const d of details.slice(0, 15)) lines.push(['', '', d]);
    if (details.length > 15) lines.push(['', '', `... ${details.length - 15} ${t.more}`]);
  };

  // 1) The project's own checks
  const knownAll = readJson(at(KNOWN));
  const accept = args.includes('--accept') && !ci;
  // Existing problems are recorded by themselves only before anything was changed.
  const userChanges = (git(root, 'status', '--porcelain') ?? '?').split('\n').map(l => l.slice(2).trim().replace(/^"/, ''))
    .filter(f => f && !/^(\.claude\/|AGENTS\.md|CLAUDE\.md|\.gitignore|\.gitattributes)/.test(f));
  const record = accept || (isNew && !ci && !knownAll && !userChanges.length);
  const known = {};
  let bad = 0, recorded = 0, unran = 0;
  for (const [s, r] of await runSteps(steps, root)) {
    if (r.code === 0) {
      const n = /\bcheck$/.test(s.run) ? null : passed(r.all); // several suites: one number would mislead
      say('✓', s.name, n ? `${n} ${t.passed}` : t.ok);
      continue;
    }
    const keys = problems(r.all, path.join(root, s.dir || '.'));
    const before = knownAll?.[s.name] || {};
    if (record && keys.length) { known[s.name] = count(keys); recorded += keys.length; say('✓', s.name, `${keys.length} ${t.old}`, keys); continue; }
    const { fresh, old, left } = compare(keys, before);
    if (Object.keys(left).length) known[s.name] = left;
    if (!keys.length) {
      // It did not run to the end: nothing was learned, so the old list stays.
      if (Object.keys(before).length) known[s.name] = before;
      bad++; unran++;
      say('✗', s.name, t.failed, plain(r.all).split('\n').filter(x => x.trim()).slice(-12).map(x => x.slice(0, 200)));
    } else if (fresh.length) {
      bad += fresh.length;
      say('✗', s.name, `${fresh.length} ${t.fresh}${old ? ` (${old} ${t.old})` : ''}`, fresh);
    } else say('✓', s.name, `${old} ${t.old}`);
  }
  if (only === undefined) {
    for (const k of ['Tests', 'Lint']) {
      if (!config.steps.some(s => s.name.startsWith(t[k]) || s.name.startsWith(t.Check))) say('-', t[k], t.none);
    }
    for (const s of extra) say('!', s.name, `${t.detected}: ${s.run}`);
  }

  // The page that explains the project: a warning when it got old
  for (const doc of kitChecks ? ['docs/architecture.md'] : []) {
    const ignored = r => git(root, 'check-ignore', '-q', r) !== null;
    const gone = staleRefs(read(at(doc)), r => fs.existsSync(at(r)) || fs.existsSync(path.join(root, path.dirname(doc), r)) || ignored(r));
    if (gone.length) say('!', doc, t.stale, gone);
  }

  // 1b) Business rules: each keeps its tests, and the tests of those that this change touches are put to the proof
  if (kitChecks && git(root, 'rev-parse', '-q', '--verify', 'HEAD') !== null) {
    const ref = baseRef(root);
    const base = ref && (git(root, 'merge-base', ref, 'HEAD') || ref);
    const r = readRules(root, base, git);
    if (r) {
      const text = (n, side) => `R${n}: ${r[side].rules[n]}`.slice(0, 160);
      const errors = [...r.twice.map(n => `R${n}: ${t.ruleTwice}`), ...r.orphan.map(n => `R${n}: ${t.ruleOrphan}`)];
      const news = [
        ...r.added.map(n => `${t.ruleNew} ${text(n, 'now')}`),
        ...r.changed.flatMap(n => [`R${n} ${t.ruleChanged}`, `  ${t.ruleWas}: ${r.before.rules[n].slice(0, 160)}`, `  ${t.ruleNow}: ${r.now.rules[n].slice(0, 160)}`]),
        ...r.removed.map(n => `${t.ruleRemoved} ${text(n, 'before')}`),
        ...r.fewer.map(n => `R${n} ${t.ruleFewer}: ${r.before.cited[n]} -> ${r.now.cited[n]}`),
        ...r.untested.map(n => `R${n}: ${t.ruleOrphan}`),
      ];
      const touched = [...new Set([...r.added, ...r.changed, ...r.fewer])].filter(n => r.now.cited[n]);
      const notes = [];
      let sure = '';
      if (touched.length && !base) notes.push(t.ruleNoBase);
      if (touched.length && !bad && !errors.length && base) {
        const p = prove(root, touched, r.now.rules, base, config.steps, config, { git, shell, problems, passed, addedLines });
        if (p.problem) notes.push(t[p.problem === 'tool' ? 'ruleTool' : 'ruleRun']);
        else {
          const old = p.asBefore.filter(n => !p.weak.includes(n));
          const what = w => (t === TEXT.pt ? w.replace('line removed', 'linha apagada').replace('condition never true', 'trava desligada').replace('comparison never true', 'comparação nunca verdadeira').replace('number plus 1', 'número mais 1').replace(' became ', ' virou ') : w);
          const spot = s => `${s.file}:${s.n} ${t.ruleSurvive} (${what(s.what)}): ${s.text}`.slice(0, 220);
          errors.push(...p.weak.map(n => `R${n}: ${t.ruleWeak}`), ...old.filter(n => r.changed.includes(n)).map(n => `R${n}: ${t.ruleBefore}`), ...p.survivors.filter(s => s.guard).map(spot));
          notes.push(...old.filter(n => r.added.includes(n)).map(n => `R${n}: ${t.ruleBefore}`), ...p.survivors.filter(s => !s.guard).map(spot), ...p.unsure.map(n => `R${n}: ${t.ruleUnsure}`));
          if (p.proved.length) sure = `${p.proved.map(n => `R${n}`).join(', ')}: ${t.ruleOk}`;
        }
      }
      bad += errors.length;
      if (errors.length) say('✗', t.Rules, `${errors.length}`, errors);
      if (news.length || notes.length) say('!', t.Rules, `${news.length ? [...new Set([...r.added, ...r.changed, ...r.removed, ...r.fewer, ...r.untested])].map(n => `R${n}`).join(', ') : notes.length} (${t.ruleReview})`, [...news, ...notes]);
      if (!errors.length && (sure || !(news.length || notes.length))) say('✓', t.Rules, sure || t.ruleTests);
    }
  }

  // 2) Secrets
  const secrets = kitChecks ? scanSecrets(root) : [];
  if (!secrets) say('-', t.secrets, t.noGit);
  else if (kitChecks) {
    const block = secrets.filter(s => s.level === 'block'), suspect = secrets.filter(s => s.level === 'suspect');
    bad += block.length;
    if (block.length) say('✗', t.secrets, `${block.length} ${t.secret}`, block.map(s => `${s.at}: ${s.what}`));
    else if (!suspect.length) say('✓', t.secrets, t.noSecret);
    if (suspect.length) say('!', t.secrets, `${suspect.length} ${t.suspect}`, suspect.map(s => s.at));
  }

  // 3) Dependencies: a warning, never a block
  for (const d of kitChecks ? config.dependencies || [] : []) {
    const n = vulnerable(d.kind, shell(d.run, path.join(root, d.dir || '.'), true));
    const name = t.deps + (d.dir && d.dir !== '.' ? ` (${d.dir})` : '');
    say(n ? '!' : n === null ? '-' : '✓', name, n ? `${n} ${t.vulnerable}` : n === null ? t.unknownDeps : t.clean);
  }

  if (!ci && config.steps.length && only === undefined) {
    // A first run that could not run everything, or that cannot tell old problems from new, does not count as the first.
    const again = isNew && !accept && (unran || (bad && !record && !knownAll));
    if (again) fs.rmSync(at(CONFIG));
    else if (recorded || (knownAll && JSON.stringify(knownAll) !== JSON.stringify(known))) save(KNOWN, known);
    if (recorded && !again) console.log(`${recorded} ${t.recorded}`);
    else if (isNew && bad && userChanges.length) console.log(t.dirty);
  }

  const width = Math.max(...lines.map(l => l[1].length));
  const text = lines.map(([m, n, x]) => (n ? `${m} ${n.padEnd(width)}  ${x}` : `  ${' '.repeat(width)}    ${x}`)).join('\n')
    + `\n\n${bad ? `${t.bad} (${bad})` : steps.length || only !== undefined ? t.good : t.nothing}`;
  console.log(`\n${text}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '```text\n' + text.replaceAll('```', "'''") + '\n```\n');
  return bad ? 1 : 0;
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => { console.error(`check: ${e.message}`); process.exitCode = 1; });
}
