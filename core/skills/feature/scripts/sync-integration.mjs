#!/usr/bin/env node
// ai-dev-kit — brings the local integration branch up to the remote one, so that a feature never
// starts from, syncs with or merges into a stale copy (another person may have merged meanwhile).
//
//   node .claude/skills/feature/scripts/sync-integration.mjs <integration branch>
//
// Only fast-forwards: never merges, rebases or discards. Works whether or not the integration
// branch is the current one. Exit codes: 0 = up to date (or no remote), 4 = the local branch has
// commits the remote does not (ahead or diverged): stop and ask; 1 = could not update (says why).

import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const gitRunner = cwd => args => {
  try { return { ok: true, out: execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }).trim() }; }
  catch (e) { return { ok: false, out: String(e.stderr || e.message).trim() }; }
};

export function sync(integration, git) {
  if (!integration) return { code: 2, text: 'usage: sync-integration.mjs <integration branch>' };
  if (!git(['remote']).out.split('\n').includes('origin')) return { code: 0, text: `${integration}: no remote, nothing to update.` };
  const f = git(['fetch', '--quiet', 'origin']);
  if (!f.ok) return { code: 1, text: `could not reach the remote: ${f.out.split('\n')[0]}` };
  const remote = git(['rev-parse', '--verify', '-q', `refs/remotes/origin/${integration}`]);
  if (!remote.ok) return { code: 0, text: `${integration}: not on the remote yet, nothing to update.` };
  const local = git(['rev-parse', '--verify', '-q', `refs/heads/${integration}`]);
  if (!local.ok) {
    const r = git(['branch', '--track', integration, `origin/${integration}`]);
    return r.ok ? { code: 0, text: `${integration}: created from origin/${integration}.` } : { code: 1, text: r.out.split('\n')[0] };
  }
  if (local.out === remote.out) return { code: 0, text: `${integration}: already up to date with origin.` };
  const behind = Number(git(['rev-list', '--count', `${integration}..origin/${integration}`]).out || 0);
  const ahead = Number(git(['rev-list', '--count', `origin/${integration}..${integration}`]).out || 0);
  if (ahead) return { code: 4, text: `${integration}: ${ahead} local commit(s) not on the remote${behind ? ` and ${behind} on the remote not here (diverged)` : ''}. Not touched: ask the user (push them, or keep them out).` };

  const current = git(['branch', '--show-current']).out;
  const r = current === integration
    ? git(['merge', '--ff-only', '--quiet', `origin/${integration}`])
    : git(['fetch', '--quiet', 'origin', `${integration}:${integration}`]);
  if (!r.ok) return { code: 1, text: `${integration}: could not fast-forward (${r.out.split('\n')[0]}). Uncommitted changes in the way?` };
  return { code: 0, text: `${integration}: updated with ${behind} commit(s) from origin.` };
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  const r = sync(process.argv[2], gitRunner(process.env.CLAUDE_PROJECT_DIR || process.cwd()));
  console.log(r.text);
  process.exit(r.code);
}
