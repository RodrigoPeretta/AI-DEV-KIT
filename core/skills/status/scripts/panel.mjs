#!/usr/bin/env node
// ai-dev-kit — live progress panel. No model involved.
//
// Usage: node .claude/skills/status/scripts/panel.mjs        (keeps running; run in the background)
//
// Local page (127.0.0.1) that reads docs/plan.md or docs/prd_progress.json, the test
// files and git every time it refreshes. Stops by itself after 2 hours without visits.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { collect, root, git, read } from './status.mjs';
import { ruleState } from './plan.mjs';

const TEXT = {
  en: { lang: 'en', waiting: 'Waiting for the plan', approve: 'The plan is waiting for your approval', todo: 'to do', untested: 'no test yet', tested: 'has test', approved: 'approved', pending: 'not started', building: 'building now', check: 'waiting for you to try it', done: 'approved', rules: 'rules with a test', now: 'Files being worked on', commits: 'Latest commits', next: 'Next', ago: 'ago', none: 'Nothing uncommitted', legend: '"Has test" means a test names the rule; whether it passes is checked at the end of the delivery. Rules that only affect the screen may have no test.', docs: 'Documents' },
  pt: { lang: 'pt-BR', waiting: 'Aguardando o plano', approve: 'O plano espera sua aprovação', todo: 'a fazer', untested: 'sem teste ainda', tested: 'com teste', approved: 'aprovada', pending: 'não começou', building: 'em construção', check: 'esperando você testar', done: 'aprovada', rules: 'regras com teste', now: 'Arquivos em andamento', commits: 'Últimos commits', next: 'Próximo passo', ago: 'atrás', none: 'Nada fora de commit', legend: '"Com teste" quer dizer que há um teste com o número da regra; se ele passa, é conferido no fim da entrega. Regras que são só de tela podem não ter teste.', docs: 'Documentos' },
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ago = ms => ms < 60e3 ? `${Math.max(0, Math.round(ms / 1e3))} s` : ms < 36e5 ? `${Math.round(ms / 60e3)} min` : `${Math.round(ms / 36e5)} h`;

export function renderPanel(s, info, t) {
  const pill = (kind, label) => `<span class="pill ${esc(kind)}">${esc(label)}</span>`;
  let body;
  if (s.stage === 'plan') {
    body = s.deliveries.map(d => {
      const done = d.status === 'done', tested = d.rules.filter(r => ruleState(d, r) === 'tested').length;
      const part = !d.rules.length ? 0 : done ? 100 : Math.round(100 * tested / d.rules.length);
      return `<section><h2>${esc(d.id)}. ${esc(d.name)} ${pill(d.status, t[d.status] || d.status)}</h2>
${d.status === 'pending' || done ? '' : `<div class="bar"><i style="width:${part}%"></i></div><p class="muted">${tested} / ${d.rules.length} ${t.rules}</p>`}
<ul>${d.rules.map(r => { const st = ruleState(d, r); return `<li><b>${esc(r.id)}</b><span>${esc(r.text)}</span>${pill(st, t[st])}</li>`; }).join('')}</ul></section>`;
    }).join('') + `<p class="muted">${t.legend}</p>`;
    if (!s.approved) body = `<p class="notice">${t.approve}</p>${body}`;
  } else if (s.stage === 'features') {
    body = `<section><ul>${s.features.map(f => `<li><b>${esc(f.id)}</b><span>${esc(f.name)}</span>${pill(f.status, f.status)}</li>`).join('')}</ul></section>`;
  } else body = `<p class="notice">${t.waiting}</p>`;
  return `<!doctype html><html lang="${t.lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="4"><title>${esc(info.title)}</title><style>
:root{color-scheme:light dark;--bg:#fff;--fg:#1b1f24;--mut:#5c6670;--line:#e1e5ea;--ac:#1a6fd4;--ok:#1b7f4b;--warn:#9a5b00}
@media(prefers-color-scheme:dark){:root{--bg:#15181c;--fg:#e8ebee;--mut:#9aa5b0;--line:#2c333b;--ac:#6cb0ff;--ok:#5cca91;--warn:#e8ae58}}
body{margin:0 auto;max-width:1100px;padding:24px 16px;font:16px/1.45 system-ui,sans-serif;background:var(--bg);color:var(--fg)}
h1{font-size:28px;margin:0 0 4px}h2{font-size:19px;margin:0 0 10px}h3{font-size:15px;margin:22px 0 6px}
.grid{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:36px;margin-top:22px}@media(max-width:760px){.grid{grid-template-columns:minmax(0,1fr)}}
section{margin-bottom:30px}ul{list-style:none;margin:0;padding:0}.muted{color:var(--mut);font-size:14px;margin:6px 0}
main li{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;padding:8px 0;border-top:1px solid var(--line)}
aside li{font-size:14px;padding:5px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}aside small{color:var(--mut)}
.pill{font-size:13px;font-weight:600;color:var(--mut);white-space:nowrap}.tested,.done,.approved,.verified{color:var(--ok)}.building,.implementing{color:var(--ac)}.check{color:var(--warn)}
.bar{height:8px;border-radius:4px;background:var(--line)}.bar i{display:block;height:8px;border-radius:4px;background:var(--ok)}.notice{font-size:18px;color:var(--warn)}
</style><h1>${esc(info.title)}</h1>${s.stage === 'plan' ? '' : `<p class="muted">${t.next}: ${esc(s.next)}</p>`}<div class="grid"><main>${body}</main><aside>
<h3>${t.now}</h3><ul>${info.files.map(f => `<li>${esc(f.name)} <small>${ago(f.age)} ${t.ago}</small></li>`).join('') || `<li><small>${t.none}</small></li>`}</ul>
<h3>${t.commits}</h3><ul>${info.commits.map(c => `<li>${esc(c.subject)} <small>${esc(c.when)}</small></li>`).join('')}</ul>
<h3>${t.docs}</h3><ul>${info.docs.map(d => `<li>${esc(d)}</li>`).join('')}</ul>
</aside></div></html>`;
}

function gather() {
  const s = collect();
  const agents = read('AGENTS.md') || '';
  const t = /Conversation[^\n]*portugu/i.test(agents) ? TEXT.pt : TEXT.en;
  // Not git(): it trims, and the first column of --porcelain may be a space.
  const changed = (git('ls-files', '-m', '-o', '--exclude-standard') || '').split('\n').filter(Boolean);
  const files = [...new Set(changed)].map(name => { try { return { name, age: Date.now() - fs.statSync(path.join(root, name)).mtimeMs }; } catch { return null; } })
    .filter(Boolean).sort((a, b) => a.age - b.age).slice(0, 8);
  const commits = (git('log', '-8', '--format=%s%x09%cd', '--date=format:%d/%m %H:%M') || '').split('\n').filter(Boolean)
    .map(l => l.split('\t')).map(([subject, when]) => ({ subject, when }));
  const docs = ['docs/plan.md', 'docs/architecture.md', 'docs/PRD.md', 'README.md'].filter(f => fs.existsSync(path.join(root, f)));
  return renderPanel(s, { title: s.title || path.basename(root), files, commits, docs }, t);
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  let last = Date.now();
  const id = encodeURIComponent(root.toLowerCase());
  const server = http.createServer((req, res) => {
    // Answer only to this machine's own name, so that no other site can read the page.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) { res.writeHead(403); return res.end(); }
    if (req.url === '/id') return res.end(id);
    last = Date.now();
    try { const html = gather(); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(html); }
    catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(String(e.message)); }
  });
  const ours = port => new Promise(ok => {
    const r = http.get({ host: '127.0.0.1', port, path: '/id', timeout: 800 }, x => { let b = ''; x.on('data', c => { b += c; }); x.on('end', () => ok(b === id)); });
    r.on('error', () => ok(false)); r.on('timeout', () => { r.destroy(); ok(false); });
  });
  const start = port => {
    if (port > 4420) { console.error('no free port between 4400 and 4420'); process.exit(1); }
    server.once('error', async e => {
      if (e.code !== 'EADDRINUSE' && e.code !== 'EACCES') { console.error(e.message); process.exit(1); }
      if (await ours(port)) { console.log(`panel already running: http://localhost:${port}`); process.exit(0); }
      start(port + 1);
    });
    server.listen(port, '127.0.0.1', () => { server.removeAllListeners('error'); console.log(`panel: http://localhost:${port}`); });
  };
  start(4400);
  setInterval(() => { if (Date.now() - last > 2 * 36e5) process.exit(0); }, 60e3).unref();
}
