#!/usr/bin/env node
// ai-dev-kit — deletes a closed feature's branch, local and remote, without asking, but only
// when nothing would be lost: everything the branch has is already in the integration branch,
// or its pull request was merged with that same last commit (squash or rebase merges).
//
//   node .claude/skills/close-feature/scripts/branch-cleanup.mjs <feature branch> <integration branch>
//
// Never touches main, master, develop, trunk or the integration branch. Prints one line per
// action; a branch it keeps comes with the reason. Exit 0 = nothing kept, 4 = something kept.

import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const PROTECTED = ['main', 'master', 'develop', 'trunk'];

const gitRunner = cwd => args => {
  try { return { ok: true, out: execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim() }; }
  catch (e) { return { ok: false, out: String(e.stderr || e.message).trim() }; }
};
const ghRunner = cwd => args => {
  try { return execFileSync('gh', args, { cwd, encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim(); }
  catch { return null; }
};

/** SHA of the last commit of a merged pull request whose head is this branch, or null. */
function mergedPrHead(gh, branch) {
  const out = gh(['pr', 'list', '--head', branch, '--state', 'merged', '--limit', '5', '--json', 'headRefOid']);
  try { return JSON.parse(out || '[]').map(p => p.headRefOid); } catch { return []; }
}

export function cleanup(branch, integration, { git, gh }) {
  const lines = [];
  let kept = false;
  if (!branch || !integration) return { code: 2, lines: ['usage: branch-cleanup.mjs <feature branch> <integration branch>'] };
  if (PROTECTED.includes(branch) || branch === integration) return { code: 4, lines: [`kept ${branch}: protected branch, never deleted`] };

  const hasRemote = git(['remote']).out.split('\n').includes('origin');
  if (hasRemote) git(['fetch', '--quiet', 'origin']);
  const target = hasRemote && git(['rev-parse', '--verify', '-q', `refs/remotes/origin/${integration}`]).ok ? `origin/${integration}` : integration;
  const inTarget = sha => git(['merge-base', '--is-ancestor', sha, target]).ok || git(['merge-base', '--is-ancestor', sha, integration]).ok;
  const prHeads = gh ? mergedPrHead(gh, branch) : [];
  const safe = sha => inTarget(sha) || prHeads.includes(sha);

  // Remote first: the local branch may be its only other copy.
  const remote = hasRemote ? git(['ls-remote', '--heads', 'origin', branch]).out.split(/\s+/)[0] : '';
  if (remote) {
    if (!safe(remote)) {
      kept = true;
      const n = git(['rev-list', '--count', `${target}..${remote}`]).out;
      lines.push(`kept origin/${branch}: ${n || 'some'} commit(s) not in ${integration}`);
    } else {
      const r = git(['push', 'origin', '--delete', branch]);
      lines.push(r.ok ? `deleted origin/${branch}` : `could not delete origin/${branch}: ${r.out.split('\n')[0]}`);
      if (!r.ok) kept = true;
    }
  } else if (hasRemote) lines.push(`origin/${branch}: already gone`);

  const local = git(['rev-parse', '--verify', '-q', `refs/heads/${branch}`]);
  if (local.ok) {
    if (git(['branch', '--show-current']).out === branch) { kept = true; lines.push(`kept ${branch}: it is the current branch; switch to ${integration} first`); }
    else if (!safe(local.out)) { kept = true; lines.push(`kept ${branch}: ${git(['rev-list', '--count', `${target}..${branch}`]).out || 'some'} commit(s) not in ${integration}`); }
    else {
      const r = git(['branch', '-d', branch]);
      if (r.ok) lines.push(`deleted ${branch}`);
      else { kept = true; lines.push(`kept ${branch}: git branch -d refused (merged as a squash); it is safe to run: git branch -D ${branch}`); }
    }
  } else lines.push(`${branch}: no local branch`);

  return { code: kept ? 4 : 0, lines };
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const [branch, integration] = process.argv.slice(2);
  const r = cleanup(branch, integration, { git: gitRunner(root), gh: ghRunner(root) });
  console.log(r.lines.join('\n'));
  process.exit(r.code);
}
