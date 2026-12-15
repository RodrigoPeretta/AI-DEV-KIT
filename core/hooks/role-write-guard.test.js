// Tests for role-write-guard. Run: node core/hooks/role-write-guard.test.js
'use strict';
const path = require('path');
const { check } = require('./role-write-guard');

const ROOT = path.resolve('/proj');
const at = p => path.join(ROOT, p);
const edit = p => ({ tool_name: 'Edit', tool_input: { file_path: p } });

const TESTER = { role: 'tester', deny: [], allow: [
  '**/*.test.*', '**/*.spec.*', '**/tests/**', '**/__tests__/**', '**/fixtures/**',
  'vitest.config.*', 'jest.config.*', 'playwright.config.*', 'package.json', 'package-lock.json', '.env.test',
  '**/*.*tests/**', '**/*tests.cs', '**/test_*.py', '**/conftest.py'] };
const DEV = { role: 'developer', allow: [], deny: [
  'stack/**',
  'docs/**/contract.md', 'docs/**/spec.md', 'docs/**/plan.md', 'docs/decisions/**', 'docs/adrs/**', 'docs/prd.md',
  '**/*.test.*', '**/*.spec.*', '**/tests/**', '**/__tests__/**',
  '**/*.*tests/**', '**/*tests.cs', '**/test_*.py', '**/conftest.py'] };
const EVAL = { role: 'evaluator', deny: [], allow: [
  'docs/**/eval-report-*.md', 'docs/**/eval-screenshots-*/**', 'docs/prd_progress.json', 'docs/prd_progress.json.tmp'] };

const cases = [
  ['tester: unit test', TESTER, edit(at('src/lib/tasks.test.ts')), 0],
  ['tester: tests folder', TESTER, edit(at('tests/api/tasks.ts')), 0],
  ['tester: package.json (test infra)', TESTER, edit(at('package.json')), 0],
  ['tester: production code', TESTER, edit(at('src/lib/tasks.ts')), 2],
  ['tester: API route', TESTER, edit(at('src/app/api/tasks/route.ts')), 2],
  ['tester: temp file outside the project', TESTER, edit(path.resolve('/tmp/x.ts')), 0],
  ['dev: code', DEV, edit(at('src/app/page.tsx')), 0],
  ['dev: prd_progress.json', DEV, edit(at('docs/prd_progress.json')), 0],
  ['dev: project guideline', DEV, edit(at('stack/skills/project-guideline/SKILL.md')), 2],
  ['dev: folder named stack inside src', DEV, edit(at('src/stack/index.ts')), 0],
  ['dev: contract', DEV, edit(at('docs/F01-login/contract.md')), 2],
  ['dev: decision', DEV, edit(at('docs/decisions/technical-decisions-auth.md')), 2],
  ['dev: tester test file (TDD enforced)', DEV, edit(at('tests/integration/login.test.ts')), 2],
  ['dev: unit test next to code', DEV, edit(at('src/lib/tz.test.ts')), 2],
  ['dev: spec (upper case)', DEV, edit(at('DOCS/F01-Login/SPEC.md')), 2],
  ['tester: C# test project', TESTER, edit(at('Todo.IntegrationTests/Api/LoginShould.cs')), 0],
  ['tester: C# production code', TESTER, edit(at('src/Todo.Api/Login.cs')), 2],
  ['tester: pytest file', TESTER, edit(at('app/test_login.py')), 0],
  ['dev: C# test project', DEV, edit(at('Todo.Tests/LoginTests.cs')), 2],
  ['dev: C# code in a folder that ends like "tests"', DEV, edit(at('src/Todo.Api/Contests/Contest.cs')), 0],
  ['dev: pytest file', DEV, edit(at('app/test_login.py')), 2],
  ['eval: report', EVAL, edit(at('docs/F01-login/eval-report-2026-12-01T10-00-00Z.md')), 0],
  ['eval: screenshot', EVAL, edit(at('docs/F01-login/eval-screenshots-2026-12-01/a.png')), 0],
  ['eval: status', EVAL, edit(at('docs/prd_progress.json')), 0],
  ['eval: code', EVAL, edit(at('src/app/page.tsx')), 2],
  ['eval: MultiEdit with a forbidden path', EVAL, { tool_name: 'MultiEdit', tool_input: { file_path: at('docs/prd_progress.json'), edits: [{ file_path: at('src/x.ts') }] } }, 2],
  ['any: Bash is not checked here', EVAL, { tool_name: 'Bash', tool_input: { command: 'echo x > src/a.ts' } }, 0],
];

let fail = 0;
for (const [desc, opts, input, expected] of cases) {
  const got = check(input, opts, ROOT).exitCode;
  const ok = got === expected;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  exit=${got} (expected ${expected})  ${desc}`);
}
console.log(fail ? `\n${fail} failure(s)` : '\nall passed');
process.exit(fail ? 1 : 0);
