// Tests for team.mjs. Run: node core/skills/feature/scripts/team.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canon, labelsFor, parseClaims, parseNotices, promptFeature, claimVerdict, context, team, claim, release, notify, reply, push, hookText, hookResult, hookJson, NOTICE_EVERY_MS } from './team.mjs';

let failed = 0;
const ok = (name, cond) => { if (!cond) { failed++; console.log('FAIL', name); } else console.log('ok  ', name); };

const issue = (n, title, login, body = '', extra = {}) => ({ number: n, title, body, author: { login }, assignees: [{ login }], createdAt: `2026-12-2${n % 10}T10:00:00Z`, updatedAt: `2026-12-2${n % 10}T10:00:00Z`, url: `https://gh/${n}`, ...extra });

// A fake GitHub: issues by label, a log of calls.
function fakeGh({ me = 'ana', people = ['ana', 'bia'], issues = {}, fail = false } = {}) {
  const calls = [];
  let next = 100;
  const gh = args => {
    calls.push(args);
    if (fail) throw new Error('gh: not logged in');
    if (args[0] === 'api' && args[1] === 'user') return me;
    if (args[0] === 'api' && /collaborators/.test(args[1])) return people.join('\n');
    if (args[0] === 'issue' && args[1] === 'list') return JSON.stringify(issues[args[args.indexOf('--label') + 1]] || []);
    if (args[0] === 'issue' && args[1] === 'create') return `https://gh/${next++}`;
    return '';
  };
  return { gh, calls };
}
function ctxWith(fake, { remote = 'origin https://github.com/o/r.git (fetch)', agents = '', now = () => 1_000_000_000, branch = 'f01-x', pushOk = true, gitCalls = [] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'team-'));
  if (agents) fs.writeFileSync(path.join(dir, 'AGENTS.md'), agents);
  const git = args => { gitCalls.push(args);
    return args[0] === 'remote' ? remote : args[0] === 'rev-parse' ? '.git-test' : args[0] === 'branch' ? branch : args[0] === 'push' ? (pushOk ? '' : null) : null; };
  fs.mkdirSync(path.join(dir, '.git-test'));
  return context(dir, { gh: fake.gh, git, now });
}

// Pure parts
ok('labels: English by default', labelsFor('', null).claim === 'in-progress');
ok('labels: Portuguese documents', labelsFor('- Generated documents (PRD): **Portuguese (pt-BR)**', null).decision === 'decisao');
ok('labels: docs/kit.json wins', labelsFor('', { team: { labels: { decision: 'decisão' } } }).decision === 'decisão');
const claims = parseClaims([
  issue(2, 'F01 in progress', 'bia', '<!-- ai-dev-kit:claim F01 -->'),
  issue(3, 'F01 in progress', 'ana', '<!-- ai-dev-kit:claim F01 -->'),
  issue(4, 'F01b em andamento', 'ana'),
]);
ok('claims: the oldest claim of a feature wins', claims.find(c => c.feature === 'F01').login === 'bia');
ok('claims: id from the title when there is no marker', claims.some(c => c.feature === 'F01b'));
ok('claims: assignee is the owner', parseClaims([{ ...issue(5, 'F02 x', 'ana'), assignees: [{ login: 'bia' }] }])[0].login === 'bia');
ok('notices: feature from the marker', parseNotices([issue(6, 'menu moves', 'bia', '<!-- ai-dev-kit:decision F01 -->')])[0].feature === 'F01');
ok('prompt: /feature F02', promptFeature('/feature F02') === 'F02');
ok('prompt: /spec-writer f01b', promptFeature('please /spec-writer f01b now') === 'F01b');
ok('ids: written as the PRD writes them', canon('f02B') === 'F02b' && canon('F07') === 'F07' && canon('f123') === 'F123');
ok('claims: an old uppercase marker still names the PRD feature', parseClaims([issue(9, 'F02B em andamento', 'ana', '<!-- ai-dev-kit:claim F02B -->')])[0].feature === 'F02b');
ok('prompt: plain talk about F02 is not a start', promptFeature('how is F02 going?') === null);
ok('verdict: other', claimVerdict(claims, 'f01', 'ana').state === 'other');
ok('verdict: mine', claimVerdict(claims, 'F01B', 'ana').state === 'mine');
ok('verdict: free', claimVerdict(claims, 'F03', 'ana').state === 'free');

// Team detection
ok('team: off without a GitHub remote', !team(ctxWith(fakeGh(), { remote: 'origin https://gitlab.com/o/r (fetch)' })).enabled);
ok('team: off when gh fails', !team(ctxWith(fakeGh({ fail: true }))).enabled);
ok('team: off with one person and no claims by others', !team(ctxWith(fakeGh({ people: ['ana'] }))).enabled);
ok('team: on with two people', team(ctxWith(fakeGh())).enabled);
ok('team: on with one collaborator when someone else claimed', team(ctxWith(fakeGh({ people: ['ana'], issues: { 'in-progress': [issue(2, 'F01 in progress', 'bia')] } }))).enabled);
{
  const f = fakeGh(); const c = ctxWith(f);
  team(c); const n = f.calls.length; team(c);
  ok('team: cached between calls', f.calls.length === n);
}

// Claim / release / notify
{
  const f = fakeGh({ issues: { 'in-progress': [issue(2, 'F01 in progress', 'bia')] } });
  const c = ctxWith(f);
  ok('claim: someone else has it → code 3', claim(c, 'F01').code === 3);
  ok('claim: nothing created when taken', !f.calls.some(a => a[1] === 'create' && a[0] === 'issue'));
  const r = claim(c, 'F02', 'f02-design');
  const created = f.calls.find(a => a[0] === 'issue' && a[1] === 'create');
  ok('claim: free → created', r.code === 0 && created);
  ok('claim: assigned to me, labeled, marker in body', created.includes('@me') && created.includes('in-progress') && created.join(' ').includes('<!-- ai-dev-kit:claim F02 -->'));
  ok('claim: label ensured first', f.calls.some(a => a[0] === 'label' && a[1] === 'create'));
  ok('release: not mine → left open', release(c, 'F01').code === 3 && !f.calls.some(a => a[1] === 'close'));
}
{
  const f = fakeGh({ issues: { 'in-progress': [issue(2, 'F02 in progress', 'ana')] } });
  const c = ctxWith(f);
  ok('claim: already mine → nothing new', claim(c, 'F02').code === 0 && !f.calls.some(a => a[0] === 'issue' && a[1] === 'create'));
  release(c, 'F02', 'merged');
  ok('release: mine → closed with comment', f.calls.some(a => a[0] === 'issue' && a[1] === 'close' && a[2] === '2' && a.includes('merged')));
}
{
  const f = fakeGh({ issues: { 'in-progress': [issue(2, 'F01 in progress', 'bia')] } });
  notify(ctxWith(f), 'F01', 'menu goes to F01b', 'details');
  const created = f.calls.find(a => a[0] === 'issue' && a[1] === 'create');
  ok('notify: assigned to who claimed the feature', created.includes('--assignee') && created.includes('bia'));
  ok('notify: decision label and marker', created.includes('decision') && created.join(' ').includes('<!-- ai-dev-kit:decision F01 -->'));
  const g = fakeGh();
  notify(ctxWith(g), 'F05', 'F05: x', 'y');
  ok('notify: unclaimed feature → no assignee', !g.calls.find(a => a[1] === 'create' && a[0] === 'issue').includes('--assignee'));
}
{
  const f = fakeGh();
  const r = notify(ctxWith(f), 'F01B', 'menu stays in F01', 'body', '4');
  const close = f.calls.find(a => a[0] === 'issue' && a[1] === 'close');
  ok('notify --supersedes: the old notice is closed with a pointer to the new one', close && close[2] === '4' && /Replaced by https:\/\/gh\/\d+/.test(close[4]));
  ok('notify unclaimed: for the team', /for the team/.test(r.text));
  const g = fakeGh(); const c = ctxWith(g);
  reply(c, '4', 'taken into the spec', true);
  ok('reply --close: closes with the comment', g.calls.some(a => a[1] === 'close' && a[2] === '4' && a.includes('taken into the spec')));
  reply(c, '5', 'I disagree', false);
  ok('reply: comments and leaves open', g.calls.some(a => a[1] === 'comment' && a[2] === '5'));
  const off = fakeGh({ people: ['ana'] });
  reply(ctxWith(off), '4', 'x', true);
  ok('reply: team off does nothing', !off.calls.some(a => a[1] === 'close'));
}
ok('off: claim does nothing', (() => { const f = fakeGh({ people: ['ana'] }); claim(ctxWith(f), 'F01'); return !f.calls.some(a => a[1] === 'create'); })());

// Push
{
  const calls = [];
  ok('push: feature branch pushed with upstream', /f01-x pushed/.test(push(ctxWith(fakeGh(), { gitCalls: calls })).text)
    && calls.some(a => a.join(' ') === 'push -q -u origin HEAD'));
  const onDev = [];
  ok('push: never the integration branch', /not a feature branch/.test(push(ctxWith(fakeGh(), { branch: 'develop', gitCalls: onDev })).text) && !onDev.some(a => a[0] === 'push'));
  ok('push: failure does not stop the work', (() => { const r = push(ctxWith(fakeGh(), { pushOk: false })); return r.code === 0 && /failed/.test(r.text); })());
  const solo = [];
  ok('push: team off → nothing pushed', /off/.test(push(ctxWith(fakeGh({ people: ['ana'] }), { gitCalls: solo })).text) && !solo.some(a => a[0] === 'push'));
  ok('claims: branch read from the claim', parseClaims([issue(4, 'F04 in progress', 'bia', '<!-- ai-dev-kit:claim F04 -->\nBuilding F04 on branch `f04-rede`.')])[0].branch === 'f04-rede');
}

// Hook
{
  let t = 1_000_000_000;
  const f = fakeGh({ issues: {
    'in-progress': [issue(2, 'F01 in progress', 'bia'), issue(3, 'F02 in progress', 'ana')],
    decision: [issue(7, 'F02: menu goes to F01b', 'bia', '<!-- ai-dev-kit:decision F02 -->\nThe menu filter moves.'), issue(8, 'mine', 'ana')],
  } });
  const c = ctxWith(f, { now: () => t });
  const start = hookText(c, { hook_event_name: 'SessionStart' });
  ok('hook start: lists others\' claims only', /F01 \(bia/.test(start) && !/F02 \(ana/.test(start));
  ok('hook start: shows notices from others, not mine', /#7/.test(start) && !/#8/.test(start));
  ok('hook start: marker hidden from the text', !/ai-dev-kit:decision/.test(start));
  ok('hook start: says how to answer', /gh issue close/.test(start));
  ok('hook start: claims stay off the screen', hookResult(c, { hook_event_name: 'SessionStart' }).user === '');
  t += 1000;
  ok('hook prompt: quiet before the interval', hookText(c, { hook_event_name: 'UserPromptSubmit', prompt: 'go on' }) === '');
  ok('hook prompt: /feature F01 taken by bia → warns at once', /F01 is being built by bia/.test(hookText(c, { hook_event_name: 'UserPromptSubmit', prompt: '/feature F01' })));
  ok('hook prompt: /feature F02 mine → no warning', !/being built/.test(hookText(c, { hook_event_name: 'UserPromptSubmit', prompt: '/feature F02' })));
  const conflict = hookResult(c, { hook_event_name: 'UserPromptSubmit', prompt: '/feature F01' });
  ok('hook prompt: conflict shown on the screen', /F01 is being built by bia/.test(conflict.user) && /https:\/\/gh\/2/.test(conflict.user));
  const json = JSON.parse(hookJson(conflict, { hook_event_name: 'UserPromptSubmit' }));
  ok('hook json: systemMessage for the user, context for the model', json.systemMessage === conflict.user
    && json.hookSpecificOutput.hookEventName === 'UserPromptSubmit' && /Do not start/.test(json.hookSpecificOutput.additionalContext));
  ok('hook prompt: no conflict → nothing on the screen', hookResult(c, { hook_event_name: 'UserPromptSubmit', prompt: '/feature F02' }).user === '');
  ok('hook json: nothing to say → no output', hookJson({ context: '', user: '' }, {}) === '');
  t += NOTICE_EVERY_MS;
  ok('hook prompt: seen notice not repeated', hookText(c, { hook_event_name: 'UserPromptSubmit', prompt: 'go on' }) === '');
  f.calls.length = 0;
  const g = fakeGh({ issues: { decision: [issue(9, 'F03: new', 'bia')] } });
  c.gh = g.gh;
  t += NOTICE_EVERY_MS;
  ok('hook prompt: new notice shown', /#9/.test(hookText(c, { hook_event_name: 'UserPromptSubmit', prompt: 'go on' })));
  const pt = ctxWith(fakeGh({ issues: { 'em-andamento': [issue(2, 'F01 em andamento', 'bia')] } }), { agents: '- Generated documents (PRD): **Portuguese (pt-BR)**' });
  ok('hook prompt: conflict on the screen in the documents\' language', /F01 está sendo feita por bia/.test(hookResult(pt, { hook_event_name: 'UserPromptSubmit', prompt: '/feature F01' }).user));
  const off = ctxWith(fakeGh({ people: ['ana'] }));
  ok('hook: team off → silent', hookText(off, { hook_event_name: 'SessionStart' }) === '');
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
