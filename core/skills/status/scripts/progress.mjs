#!/usr/bin/env node
// ai-dev-kit — keeps docs/progress.md up to date on the short path. No model involved.
// Runs as a PostToolUse hook. Does nothing without docs/plan.md and never fails the tool call.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ruleState } from './plan.mjs';

const TEXT = {
  en: { todo: '⬜ to do', untested: '🔨 no test yet', tested: '🧪 has test', approved: '✅ approved', pending: '⬜ not started', building: '🔨 building', check: '👀 waiting for you to try it', done: '✅ approved', rules: 'rules with a test', rule: 'Rule', what: 'What it says', state: 'State', approve: 'The plan is waiting for your approval.', note: 'Updated automatically. "Has test" means a test names the rule; whether it passes is checked at the end of the delivery. Rules that only affect the screen may have no test.', commits: 'Latest commits' },
  pt: { todo: '⬜ a fazer', untested: '🔨 sem teste ainda', tested: '🧪 com teste', approved: '✅ aprovada', pending: '⬜ não começou', building: '🔨 em construção', check: '👀 esperando você testar', done: '✅ aprovada', rules: 'regras com teste', rule: 'Regra', what: 'O que diz', state: 'Situação', approve: 'O plano espera sua aprovação.', note: 'Atualizado sozinho. "Com teste" quer dizer que há um teste com o número da regra; se ele passa, é conferido no fim da entrega. Regras que são só de tela podem não ter teste.', commits: 'Últimos commits' },
};

export function renderProgress(s, commits, lang = 'en') {
  const t = TEXT[lang];
  const cell = x => String(x).replace(/\|/g, '\\|');
  const out = [`# ${s.title}`, ''];
  if (!s.approved) out.push(`**${t.approve}**`, '');
  for (const d of s.deliveries) {
    out.push(`## ${d.id}. ${d.name}`, '');
    const n = d.rules.filter(r => r.tests).length;
    if (d.status === 'pending' || d.status === 'done' || !d.rules.length) out.push(`**${t[d.status] || d.status}**`, '');
    else {
      const full = Math.round(10 * n / d.rules.length);
      out.push(`**${t[d.status] || d.status}** ${'█'.repeat(full)}${'░'.repeat(10 - full)} ${n}/${d.rules.length} ${t.rules}`, '');
    }
    if (d.rules.length) out.push(`| ${t.rule} | ${t.what} | ${t.state} |`, '|---|---|---|', ...d.rules.map(r => `| ${r.id} | ${cell(r.text)} | ${t[ruleState(d, r)]} |`), '');
  }
  if (commits.length) out.push(`## ${t.commits}`, '', ...commits.map(c => `- ${c}`), '');
  out.push(`_${t.note}_`, '');
  return out.join('\n');
}

const isMain = Boolean(process.argv[1]) &&
  import.meta.url.toLowerCase() === pathToFileURL(path.resolve(process.argv[1])).href.toLowerCase();
if (isMain) {
  try {
    const base = process.env.CLAUDE_PROJECT_DIR;
    if (base) process.chdir(base);
    if (fs.existsSync('docs/plan.md')) {
      const { collect, root, git, read } = await import('./status.mjs'); // reads the folder when loaded
      const s = collect();
      if (s.stage === 'plan') {
        const commits = (git('log', '-8', '--format=%cd  %s', '--date=format:%d/%m %H:%M') || '').split('\n').filter(Boolean);
        const lang = /Conversation[^\n]*portugu/i.test(read('AGENTS.md') || '') || /[ãõç]/.test(read('docs/plan.md')) ? 'pt' : 'en';
        const text = renderProgress(s, commits, lang);
        if (read('docs/progress.md') !== text) fs.writeFileSync(path.join(root, 'docs', 'progress.md'), text);
      }
    }
  } catch { /* progress is a courtesy: never get in the way */ }
}
