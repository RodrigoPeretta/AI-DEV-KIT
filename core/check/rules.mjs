// ai-dev-kit — living rules, part of the check (node .claude/check.mjs).
//
// A business rule is a numbered line, in docs/rules.md or in the Rules section of docs/plan.md:
//   - **R7.** Who has a late loan cannot renew. (`src/domain/loans.ts`)
// and the name of each of its tests has the number: it('R7: ...'), void R7_...(), def test_R7_...
//
// Two questions, without any model:
//   1. Does each rule still have its tests, and which rules does this change touch?
//   2. Are the tests of the touched rules any good? In a COPY of the project, the change is undone
//      and then the new code is broken on purpose: a test that never fails proves nothing.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FILES = ['docs/rules.md', 'docs/plan.md'];
const CODE = /\.(cs|fs|vb|[cm]?[jt]s|py|java|kt|go|rb|php|rs|dart|swift)$/i; // no screens: their lines are rarely rules
const TEST = /(^|[\/_.-])(tests?|specs?|testes?|__tests__|e2e)([\/_.-]|$)|tests?\.cs$|testes?\.cs$|test\.(java|kt)$/i;
const NOT_PRODUCT = /(^|\/)(\.claude|node_modules|migrations?|migracoes|generated|scripts?|docs|bin|obj|dist)\/|\.config\.|\.d\.ts$|\.designer\.cs$/i;
export const isTest = f => TEST.test(f) && /\.(cs|fs|vb|[cm]?[jt]sx?|py|java|kt|go|rb|php|rs|dart|swift)$/i.test(f);
export const isProduct = f => CODE.test(f) && !isTest(f) && !NOT_PRODUCT.test(f);

/** Rules of a document: { number: text } and the numbers that appear twice. */
export function parseRules(text, plan = false) {
  let body = text.replace(/\r\n/g, '\n').replace(/^```[\s\S]*?^```/gm, '');
  const required = new Set();
  if (plan) {
    // In a plan, a rule needs its test only after its delivery is done.
    for (const l of body.split('\n').filter(x => /^\|\s*\d+\s*\|.*\|\s*done\s*\|\s*$/i.test(x))) {
      for (const m of l.matchAll(/R(\d+)(?:\s*(?:-|–|to|a|até)\s*R(\d+))?/g)) {
        for (let i = Number(m[1]); i <= Math.min(Number(m[2] ?? m[1]), Number(m[1]) + 500); i++) required.add(String(i));
      }
    }
    body = body.split(/^## Rules[ \t]*$/m)[1]?.split(/^## /m)[0] || '';
  }
  const rules = {}, twice = [];
  for (const m of body.matchAll(/^\s*(?:[-*]\s+)?(?:\*\*)?R(\d+)(?:\*\*)?[.:](?:\*\*)?\s+(.+)$/gm)) {
    if (plan && !required.has(m[1])) continue;
    if (m[1] in rules) twice.push(m[1]);
    rules[m[1]] = m[2].trim();
  }
  return { rules, twice };
}

const TEST_NAME = /\b(it|test|describe|context)\b[\w.]*\s*[(`]|\b(def|func|fun|void|Task|function)\b|^\s*(public|async)\b/;
/** Test names that cite each rule: { number: count }. */
export function citedRules(texts) {
  const out = {};
  for (const t of texts) {
    for (const l of t.split('\n')) {
      if (/^\s*(\/\/|#|\*)/.test(l) || !TEST_NAME.test(l) || /\.(skip|todo)\b|\bxit\b/.test(l)) continue;
      for (const m of new Set([...l.matchAll(/(?<![A-Za-z0-9])R(\d+)(?![A-Za-z0-9])/g)].map(x => x[1]))) out[m] = (out[m] || 0) + 1;
    }
  }
  return out;
}

/** What text says, without where and since when: moving a file does not change a rule. */
const meaning = t => t.replace(/\((?=[^()]*`)[^()]*\)|[*_`]/g, '').replace(/\s+/g, ' ').trim();

/** Compares the rules before and now. Blocks: twice, orphan. Touched: new, changed, or with fewer tests. */
export function compareRules(before, now) {
  const r = { twice: now.twice, orphan: [], fewer: [], added: [], changed: [], removed: [], untested: [] };
  for (const [n, text] of Object.entries(now.rules)) {
    const old = before.rules[n], tests = now.cited[n] || 0, had = before.cited[n] || 0;
    const isNew = old === undefined, changed = !isNew && meaning(old) !== meaning(text);
    if (isNew) r.added.push(n);
    if (changed) r.changed.push(n);
    if (!tests) (isNew || changed || had ? r.orphan : r.untested).push(n);
    else if (!isNew && tests < had) r.fewer.push(n);
  }
  for (const n of Object.keys(before.rules)) if (!(n in now.rules)) r.removed.push(n);
  return r;
}

// ---------------------------------------------------------------- breaking the code on purpose

// Never touched: what acts outside the program, and what could loop forever.
const DANGEROUS = /\b(delete|remove|drop|truncate|exec\w*|rm\w*|unlink|kill|spawn|send\w*|mail\w*|fetch|http\w*|File|Directory|fs|shutil|while|for|foreach|process)\b|\+\+|--|\+=|-=/i;
const NOISE = /\b(log\w*|console|print\w*|trace|debug|using|import|export \*|namespace|package|require)\b|^\s*(\/\/|#|\*|\/\*|\[|@|\}|\{|case\b|type\b|interface\b)/i;

/** The line with the condition of its "if" replaced, or null. */
function forceIf(line, value) {
  const at = /\bif\s*\(/.exec(line);
  if (!at) return /^\s*(if|elif)\s.+:\s*$/.test(line) ? line.replace(/\b(if|elif)\s.+:/, `$1 ${value === 'false' ? 'False' : 'True'}:`) : null;
  const open = at.index + at[0].length - 1;
  let depth = 0;
  for (let i = open; i < line.length; i++) {
    if (line[i] === '(') depth++;
    else if (line[i] === ')' && --depth === 0) return `${line.slice(0, open + 1)}${value}${line.slice(i)}`;
  }
  return null;
}

/** Ways of breaking one line: [{ line, what }], the most telling first. */
export function breakLine(line) {
  if (!line.trim() || /check:not-a-rule/.test(line) || DANGEROUS.test(line) || NOISE.test(line)) return [];
  const out = [];
  const add = (l, what) => { if (l !== null && l !== line) out.push({ line: l, what }); };
  const indent = /^\s*/.exec(line)[0];
  if (/^\s*(await\s+)?[A-Za-z_][\w.]*(<[\w, ]+>)?\(.*\);\s*$/.test(line)) add(`${indent};`, 'line removed');
  add(forceIf(line, 'false'), 'condition never true');
  // Outside quotes only: the text of a message is not logic.
  const code = line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, m => ' '.repeat(m.length));
  const swap = (re, to, what) => {
    const m = re.exec(code);
    if (m) add(line.slice(0, m.index) + (typeof to === 'function' ? to(m[0]) : to) + line.slice(m.index + m[0].length), what);
  };
  // A lock that is not an if (a validator call, a filter): its first comparison never true.
  if (!forceIf(line, 'false')) swap(/!?[A-Za-z_][\w.?]*(?:\([^()]*\))?(?:\[[^\]]*\])? (?:<=|>=|<|>|===|!==|==|!=) -?[\w.?]+(?:\([^()]*\))?/, 'false', 'comparison never true');
  swap(/ <= /, ' < ', '<= became <');
  swap(/ >= /, ' > ', '>= became >');
  swap(/ < (?=\S)/, ' <= ', '< became <=');
  swap(/ > (?=\S)/, ' >= ', '> became >=');
  swap(/===/, '!==', '=== became !==');
  swap(/!==/, '===', '!== became ===');
  swap(/(?<![=!<>])==(?!=)/, '!=', '== became !=');
  swap(/(?<!=)!=(?!=)/, '==', '!= became ==');
  swap(/&&/, '||', '&& became ||');
  swap(/\|\|/, '&&', '|| became &&');
  swap(/ and /, ' or ', 'and became or');
  swap(/ or /, ' and ', 'or became and');
  swap(/ \+ (?=[\w(])/, ' - ', '+ became -');
  swap(/ - (?=[\w(])/, ' + ', '- became +');
  swap(/ \* (?=[\w(])/, ' / ', '* became /');
  swap(/\btrue\b/, 'false', 'true became false');
  swap(/\bfalse\b/, 'true', 'false became true');
  swap(/(?<=(?:=|<|>|\(|,|return) ?)\b\d+\b/, m => String(Number(m) + 1), 'number plus 1');
  return out.filter((m, i) => out.findIndex(x => x.line === m.line) === i);
}

/** Up to "max" ways of breaking the given lines, spread over them. lines: [{ file, n, text }]. */
export function mutants(lines, max) {
  const per = lines.map(l => breakLine(l.text).map(m => ({ file: l.file, n: l.n, from: l.text, ...m })));
  const out = [];
  for (let round = 0; out.length < max && per.some(p => p.length > round); round++) {
    const row = per.filter(p => p[round]).map(p => p[round]);
    const room = max - out.length;
    // Too many lines: an even sample, not only the first file.
    for (let i = 0; i < Math.min(room, row.length); i++) out.push(row[row.length <= room ? i : Math.floor((i * row.length) / room)]);
  }
  return out;
}

/** Command that runs only the tests of some rules, or null. Override: check.json "ruleTests", with {rules} = "7|8". */
export function ruleCommand(root, files, steps, numbers) {
  const any = numbers.join('|');
  const read = f => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return ''; } };
  const out = [];
  for (const f of files.filter(x => /(^|\/)package\.json$/.test(x))) {
    let pkg; try { pkg = JSON.parse(read(f)); } catch { continue; }
    const deps = { ...pkg.dependencies, ...pkg.devDependencies }, dir = path.posix.dirname(f);
    if (deps.vitest) out.push({ dir, run: `npx --no-install vitest run -t "R(${any})[^0-9]"` });
    else if (deps.jest || deps['ts-jest']) out.push({ dir, run: `npx --no-install jest -t "R(${any})[^0-9]"` });
    else if (/node --test/.test(pkg.scripts?.test || '')) out.push({ dir, run: `node --test --test-name-pattern="R(${any})[^0-9]"` });
  }
  const net = steps.find(s => /^dotnet test /.test(s.run));
  if (net) out.push({ dir: net.dir, run: `${net.run.replace(/ --no-build/, '')} --filter "${numbers.map(n => `FullyQualifiedName~R${n}_`).join('|')}"` });
  if (steps.some(s => /pytest/.test(s.run))) out.push({ dir: '.', run: `python -m pytest -q -k "${numbers.map(n => `R${n}_`).join(' or ')}"` });
  if (steps.some(s => /^go test/.test(s.run))) out.push({ dir: '.', run: `go test ./... -v -run "R(${any})_"` });
  return out;
}

/** Copies the project (without what git ignores) to a temporary folder; the installed packages are linked. */
function copyProject(root, files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'adk-rules-')));
  const links = [];
  for (const f of files) {
    const from = path.join(root, f);
    if (!fs.existsSync(from) || !fs.statSync(from).isFile()) continue;
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(from, path.join(dir, f));
    if (path.posix.basename(f) === 'package.json') {
      const mod = path.join(path.dirname(from), 'node_modules');
      if (fs.existsSync(mod)) { const l = path.join(dir, path.dirname(f), 'node_modules'); fs.symlinkSync(mod, l, 'junction'); links.push(l); }
    }
  }
  return {
    dir,
    remove() {
      // The links first, and never a folder that still has one: what is behind them is the real thing.
      for (const l of links) { try { fs.unlinkSync(l); } catch { try { fs.rmdirSync(l); } catch { /* checked below */ } } }
      const linked = links.some(l => { try { fs.lstatSync(l); return true; } catch { return false; } });
      if (!linked) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* temporary folder */ }
    },
  };
}

/**
 * Proves the tests of the touched rules. Returns { weak, unsure, asBefore, survivors, tried, proved } or { problem }.
 * tools: { git, shell, problems, passed, addedLines } from check.mjs.
 */
export function prove(root, numbers, rules, base, steps, config, tools) {
  const { git, shell, problems, passed, addedLines } = tools;
  const files = (git(root, 'ls-files', '-c', '-o', '--exclude-standard', '-z') || '').split('\0').filter(f => f && !f.startsWith('.claude/'));
  const custom = config.ruleTests && [{ dir: config.ruleTests.dir || '.', run: config.ruleTests.run.replaceAll('{rules}', numbers.join('|')) }];
  const commands = custom || ruleCommand(root, files, steps, numbers);
  if (!commands.length) return { problem: 'tool' };

  const diff = git(root, 'diff', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', '--ignore-space-at-eol', '-U0', base) || '';
  const changedFiles = (git(root, 'diff', '--name-only', '-z', base) || '').split('\0').filter(Boolean);
  const untracked = (git(root, 'ls-files', '-o', '--exclude-standard', '-z') || '').split('\0').filter(Boolean);
  const linesOf = f => { try { return fs.readFileSync(path.join(root, f), 'utf8').split('\n').map((text, i) => ({ file: f, n: i + 1, text: text.replace(/\r$/, '') })); } catch { return []; } };
  const changed = [...addedLines(diff).map(l => ({ ...l, text: l.text.replace(/\r$/, '') })), ...untracked.flatMap(linesOf)].filter(l => isProduct(l.file));
  // A rule with nothing changed (written down now, or that lost a test): the files that its line cites.
  const cited = [...new Set(numbers.flatMap(n => [...(rules[n] || '').matchAll(/`([^`\s]+)`/g)].map(m => m[1].replace(/:\d.*$/, ''))))].filter(f => files.includes(f) && isProduct(f));
  const max = config.ruleMutants ?? 12;
  const list = mutants(changed, max);
  if (list.length < max) {
    const seen = new Set(list.map(m => `${m.file}:${m.n}`));
    list.push(...mutants(cited.filter(f => !changed.some(l => l.file === f)).flatMap(linesOf).filter(l => !seen.has(`${l.file}:${l.n}`)), max - list.length));
  }
  const undo = [...new Set([...changedFiles, ...untracked])].filter(isProduct);

  const until = Date.now() + (config.ruleMinutes ?? 5) * 60000;
  const left = () => Math.max(1, (until - Date.now()) / 60000 + 1);
  const copy = copyProject(root, files);
  try {
    const run = () => {
      const all = commands.map(c => shell(c.run, path.join(copy.dir, c.dir), true, left()));
      return { code: Math.max(...all.map(r => r.code)), keys: all.flatMap(r => problems(r.all, copy.dir)).filter(k => k.startsWith('FAIL ')), passed: all.reduce((t, r) => t + (passed(r.all) || 0), 0), all };
    };
    const first = run();
    if (!first.passed || first.keys.length) return { problem: 'run' };
    const killed = new Set();
    const note = keys => { for (const k of keys) for (const n of numbers) if (new RegExp(`(?<![A-Za-z0-9])R${n}(?![A-Za-z0-9])`).test(k)) killed.add(n); };

    // 1) Without the change
    const asBefore = [];
    if (undo.length) {
      for (const f of undo) {
        const old = git(root, 'show', `${base}:${f}`);
        if (old === null) fs.rmSync(path.join(copy.dir, f), { force: true }); else fs.writeFileSync(path.join(copy.dir, f), old + '\n');
      }
      const r = run();
      note(r.keys);
      if (r.code === 0 || r.keys.length) asBefore.push(...numbers.filter(n => !killed.has(n)));
      for (const f of undo) { const p = path.join(root, f); if (fs.existsSync(p)) { fs.mkdirSync(path.dirname(path.join(copy.dir, f)), { recursive: true }); fs.copyFileSync(p, path.join(copy.dir, f)); } else fs.rmSync(path.join(copy.dir, f), { force: true }); }
    }

    // 2) The code broken on purpose
    const survivors = [];
    let tried = 0;
    for (const m of list) {
      if (Date.now() > until) break;
      const p = path.join(copy.dir, m.file), good = fs.readFileSync(p, 'utf8');
      const ls = good.split('\n');
      if (ls[m.n - 1]?.replace(/\r$/, '') !== m.from) continue;
      ls[m.n - 1] = m.line;
      fs.writeFileSync(p, ls.join('\n'));
      const r = run();
      fs.writeFileSync(p, good);
      if (!r.keys.length && r.code !== 0) continue; // it does not even compile: says nothing
      tried++;
      note(r.keys);
      if (!r.keys.length) survivors.push({ ...m, text: m.from.trim(), guard: /removed|never/.test(m.what) && changed.some(l => l.file === m.file && l.n === m.n) });
    }

    // 3) A lock that this change wrote and that can be taken away: does any test at all notice?
    const suite = steps.filter(s => /test/i.test(s.run) || /^(Test|Check|Verif)/i.test(s.name || '')).map(s => ({ ...s, run: s.run.replace(/ --no-build/, '') }));
    const whole = () => Math.max(0, ...suite.map(s => shell(s.run, path.join(copy.dir, s.dir || '.'), true, left()).code));
    const locks = survivors.filter(s => s.guard);
    const judge = suite.length > 0 && locks.length > 0 && whole() === 0;
    for (const s of locks) {
      if (!judge || Date.now() > until) { s.guard = false; continue; }
      const p = path.join(copy.dir, s.file), good = fs.readFileSync(p, 'utf8'), ls = good.split('\n');
      ls[s.n - 1] = s.line;
      fs.writeFileSync(p, ls.join('\n'));
      s.noticed = whole() !== 0;
      fs.writeFileSync(p, good);
    }
    const proved = numbers.filter(n => killed.has(n));
    // Nothing could be broken: there is no ground to accuse the test.
    const rest = numbers.filter(n => !killed.has(n));
    return { weak: tried ? rest : [], unsure: tried ? [] : rest, asBefore, survivors: survivors.filter(s => !s.noticed), tried, proved };
  } finally { copy.remove(); }
}

/** Rules before (at a commit) and now. */
export function readRules(root, base, git) {
  const merge = list => {
    const rules = {}, twice = [];
    for (const r of list) { twice.push(...r.twice); for (const [n, t] of Object.entries(r.rules)) { if (n in rules) twice.push(n); rules[n] = t; } }
    return { rules, twice: [...new Set(twice)] };
  };
  const nowText = f => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return ''; } };
  const now = merge(FILES.map(f => parseRules(nowText(f), f.endsWith('plan.md'))));
  const before = merge(base ? FILES.map(f => parseRules(git(root, 'show', `${base}:${f}`) || '', f.endsWith('plan.md'))) : []);
  if (!Object.keys(now.rules).length && !Object.keys(before.rules).length) return null;
  const files = (git(root, 'ls-files', '-c', '-o', '--exclude-standard', '-z') || '').split('\0').filter(f => f && isTest(f) && !f.startsWith('.claude/'));
  now.cited = citedRules(files.map(nowText));
  const old = base ? (git(root, 'ls-tree', '-r', '--name-only', '-z', base) || '').split('\0').filter(f => f && isTest(f) && !f.startsWith('.claude/')) : [];
  // One command for all of them: the lines of the test files that cite any rule.
  const cites = old.length ? (git(root, 'grep', '-h', '-E', 'R[0-9]+', base, '--', ...old.slice(0, 2000)) || '') : '';
  before.cited = citedRules([cites]);
  return { before, now, ...compareRules(before, now) };
}
