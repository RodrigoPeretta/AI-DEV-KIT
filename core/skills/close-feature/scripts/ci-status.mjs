#!/usr/bin/env node
// Last result of every GitHub Actions workflow on the given branches, so that a workflow
// that fails in silence (a deploy, the migrations) is seen. Usage:
//   node .claude/skills/close-feature/scripts/ci-status.mjs <branch> [branch ...] [--wait] [--sha=<commit>]
// --sha: that commit must already have runs; --wait: waits for what is running (up to 45 min).
// Exit codes: 0 = all passed, 1 = something failed, 2 = still running, 3 = could not check,
// 4 = GitHub did not start the jobs (billing, spending limit, runners): nothing in the code failed.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const FAILED = ['failure', 'timed_out', 'startup_failure', 'action_required'];

/** The newest run of each workflow per branch; a cancelled or skipped run says nothing, so the one before counts. */
export function latest(runs) {
  const byKey = new Map();
  for (const r of [...runs].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))) {
    if (r.status === 'completed' && !['success', ...FAILED].includes(r.conclusion)) continue;
    const key = `${r.headBranch}\n${r.workflowName}`;
    if (!byKey.has(key)) byKey.set(key, { ...r, streak: 0, open: true });
    const top = byKey.get(key);
    if (top.open && FAILED.includes(r.conclusion)) top.streak++;
    else if (r.status === 'completed') top.open = false;
  }
  return [...byKey.values()];
}

export function verdict(runs, sha) {
  const rows = latest(runs);
  const failed = rows.filter(r => FAILED.includes(r.conclusion));
  const running = rows.filter(r => r.status !== 'completed');
  const waitingForSha = Boolean(sha) && !runs.some(r => String(r.headSha).startsWith(sha));
  return { rows, failed, code: failed.length ? 1 : running.length || waitingForSha ? 2 : 0, waitingForSha };
}

/** A failed run whose failed jobs never started (no step ran): GitHub refused it, the code was not tested. */
export const notStarted = jobs => {
  const failed = (jobs || []).filter(j => FAILED.includes(j.conclusion));
  return failed.length > 0 && failed.every(j => !(j.steps || []).length);
};

const FIELDS = 'databaseId,workflowName,headBranch,headSha,status,conclusion,createdAt,url';
const jobsOf = id => JSON.parse(execFileSync('gh', ['run', 'view', String(id), '--json', 'jobs'], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] })).jobs;
const read = branch => JSON.parse(execFileSync('gh', ['run', 'list', '--branch', branch, '--limit', '100', '--json', FIELDS], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const branches = args.filter(a => !a.startsWith('--'));
  const sha = args.find(a => a.startsWith('--sha='))?.slice(6);
  if (!branches.length) { console.error('usage: ci-status.mjs <branch> [branch ...] [--wait] [--sha=<commit>]'); process.exit(3); }
  const until = Date.now() + (args.includes('--wait') ? 45 * 60000 : 0);
  for (;;) {
    let v;
    try { v = verdict(branches.flatMap(read), sha); } catch (e) {
      console.log(`could not check GitHub Actions: ${String(e.stderr || e.message).trim().split('\n')[0]}`);
      process.exit(3);
    }
    if (v.code === 2 && Date.now() < until) { await new Promise(r => setTimeout(r, 15000)); continue; }
    if (!v.rows.length) console.log(`no workflow has run on ${branches.join(', ')}`);
    for (const r of v.rows) {
      const state = r.status === 'completed' ? r.conclusion : r.status;
      console.log(`${FAILED.includes(r.conclusion) ? 'FAILED ' : '       '}${r.workflowName} on ${r.headBranch}: ${state}${r.streak > 1 ? `, ${r.streak} times in a row` : ''} (${String(r.headSha).slice(0, 7)})${FAILED.includes(r.conclusion) ? ` ${r.url}` : ''}`);
    }
    if (v.waitingForSha) console.log(`no run yet for ${sha}`);
    if (v.code === 1) {
      let refused = false;
      try { refused = v.failed.every(r => notStarted(jobsOf(r.databaseId))); } catch { /* jobs unreadable: a failure as usual */ }
      if (refused) {
        console.log('CI DID NOT START: GitHub did not run the jobs (billing, spending limit or runners). Nothing in the code failed; the person who owns the account solves it (GitHub > Settings > Billing and plans > Budgets), then the run is started again.');
        process.exit(4);
      }
    }
    process.exit(v.code);
  }
}
