// ai-dev-kit — the visual views of /status: the overview for whoever follows the project,
// and every feature by wave. Pure functions over the status computed by status.mjs and the
// facts collect() adds to each row (who, when, journal). No model, no I/O.

export const WORDS = {
  en: {
    progress: 'Progress', of: 'of', wave: 'Wave', waves: 'Waves', to: 'to', id: 'ID', feature: 'Feature', who: 'Who',
    stage: 'Stage', ago: 'For', when: 'When', deps: 'Depends on', frees: 'Frees', missing: 'Missing',
    inProgress: 'In progress', attention: 'Needs attention', recent: 'Done recently', next: 'Next up',
    nothingActive: 'Nothing in progress.', nothingAttention: 'Nothing needs attention.', nothingDone: 'Nothing done yet.',
    waiting: 'waiting', active: n => `${n} in progress`, behindShort: id => `${id} left behind`,
    done: 'done', readyToStart: 'ready to start', leftBehind: 'left behind', all: 'all', allOthers: 'all the others',
    now: 'now', and: 'and',
    steps: ['spec', 'tests', 'build', 'verify', 'fix', 'confirm'], specReady: 'spec ready', humanCheck: 'human check',
    behind: (f, w, since, frees) => `🕒 **${f}** was left behind: it is from wave ${w}, ready${since ? ` since ${since}` : ''} and nobody took it.${frees ? ` It holds up ${frees}.` : ''}`,
    stalled: (f, d, last) => `🛑 **${f}** has had no push for ${d} days (last on ${last}).`,
    cycle: (f, n) => `🔁 **${f}** is in fix cycle ${n}.`,
    failed: f => `❌ **${f}** failed its evaluation.`,
    blocked: f => `⛔ **${f}**: merge blocked.`,
    question: (q, text, affects) => `❓ **${q}** waits for a decision: ${text}${affects ? ` (holds up ${affects})` : ''}.`,
    merged: (f, id, n) => `🔀 **${f}**: pull request #${n} was merged; finish with \`/close-feature ${id}\`.`,
    releasable: 'Done features not yet released: /release when you want a version.',
    more: 'Every feature: /status all · one feature: /status F<ID>',
    pace: 'Pace and estimate', paceL: 'Pace', leftL: 'Left', estimateL: 'Estimate', rangeL: 'Range',
    paceV: (n, h, each) => `${n} ${n === 1 ? 'feature' : 'features'} in ${h} of build · ~${each} each`,
    leftV: (n, c) => `${n} features · ${c} criteria in the PRD`,
    estimateV: (h, p, each) => `**~${h} of build**${p > 1 ? ` · with ${p} people in parallel, ~${each} each` : ''}`,
    rangeV: (lo, hi, conf, n) => `from ${lo} to ${hi} · confidence ${conf}: ${n} ${n === 1 ? 'measure' : 'measures'}`,
    conf: ['low', 'medium', 'good'],
    paceNote: 'Build time runs from the spec commit to the close; size is the number of criteria of each feature in the PRD.',
  },
  pt: {
    progress: 'Progresso', of: 'de', wave: 'Onda', waves: 'Ondas', to: 'a', id: 'ID', feature: 'Funcionalidade', who: 'Quem',
    stage: 'Etapa', ago: 'Há', when: 'Quando', deps: 'Depende de', frees: 'Libera', missing: 'Falta',
    inProgress: 'Em andamento', attention: 'Precisa de atenção', recent: 'Concluídas recentemente', next: 'Próximas',
    nothingActive: 'Nada em andamento.', nothingAttention: 'Nada precisa de atenção.', nothingDone: 'Nada concluído ainda.',
    waiting: 'esperando', active: n => `${n} em andamento`, behindShort: id => `${id} ficou para trás`,
    done: 'concluída', readyToStart: 'pode começar', leftBehind: 'ficou para trás', all: 'todas', allOthers: 'todas as outras',
    now: 'agora', and: 'e',
    steps: ['spec', 'testes', 'implementação', 'verificação', 'correção', 'confirmação'], specReady: 'spec pronta', humanCheck: 'verificação humana',
    behind: (f, w, since, frees) => `🕒 **${f}** ficou para trás: é da onda ${w}, está pronta${since ? ` desde ${since}` : ''} e ninguém pegou.${frees ? ` Trava ${frees}.` : ''}`,
    stalled: (f, d, last) => `🛑 **${f}** está sem push há ${d} dias (o último foi em ${last}).`,
    cycle: (f, n) => `🔁 **${f}** está no ${n}º ciclo de correção.`,
    failed: f => `❌ **${f}** falhou na avaliação.`,
    blocked: f => `⛔ **${f}**: merge bloqueado.`,
    question: (q, text, affects) => `❓ **${q}** espera uma decisão: ${text}${affects ? ` (trava ${affects})` : ''}.`,
    merged: (f, id, n) => `🔀 **${f}**: o PR #${n} foi mesclado; falta \`/close-feature ${id}\`.`,
    releasable: 'Há funcionalidades concluídas sem versão: /release quando quiser uma versão.',
    more: 'Todas as funcionalidades: /status all · uma funcionalidade: /status F<ID>',
    pace: 'Ritmo e estimativa', paceL: 'Ritmo', leftL: 'Falta', estimateL: 'Estimativa', rangeL: 'Faixa',
    paceV: (n, h, each) => `${n} ${n === 1 ? 'funcionalidade' : 'funcionalidades'} em ${h} de construção · ~${each} cada`,
    leftV: (n, c) => `${n} funcionalidades · ${c} critérios no PRD`,
    estimateV: (h, p, each) => `**~${h} de construção**${p > 1 ? ` · com ${p} pessoas em paralelo, ~${each} cada` : ''}`,
    rangeV: (lo, hi, conf, n) => `de ${lo} a ${hi} · confiança ${conf}: ${n} ${n === 1 ? 'medida' : 'medidas'}`,
    conf: ['baixa', 'média', 'boa'],
    paceNote: 'Construção: do commit da spec ao close. Tamanho: os critérios de cada funcionalidade no PRD.',
  },
};

const DAY = 24 * 60 * 60 * 1000;
const dm = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '';
const isoOf = ts => new Date(ts).toISOString().slice(0, 10);
const list = (W, ids) => ids.length < 2 ? ids.join('') : `${ids.slice(0, -1).join(', ')} ${W.and} ${ids.at(-1)}`;
const named = r => `${r.name} (${r.id})`;

/** Ten squares: 🟩 done, 🟨 started, ⬜ the rest. */
export function bar(done, started, total, size = 10) {
  if (!total) return '⬜'.repeat(size);
  const g = Math.round(size * done / total);
  let y = Math.round(size * (done + started) / total) - g;
  if (started && !y && g < size) y = 1;
  return '🟩'.repeat(g) + '🟨'.repeat(y) + '⬜'.repeat(size - g - y);
}

/**
 * Where a feature is among the six stages (spec, tests, build, verify, fix, confirm): 1 to 6.
 * From its status, and from the journal's "Now" ("Step 3b", "Etapa 5") while it is being built.
 */
export function stageIndex(r) {
  if (r.status === 'done' || r.stage === 'verified') return 6;
  if (r.stage === 'writing spec' || r.stage === 'spec ready') return 1;
  const step = /(?:Step|Etapa)\s+(\d+)(b?)/i.exec(r.now || '');
  if (step) {
    const n = Number(step[1]);
    if (n <= 2) return 2;
    if (n === 3) return step[2] ? 4 : 3;
    if (n === 4) return 4;
    if (n === 5) return 5;
    return 6;
  }
  return { implementing: 3, implemented: 4, fail: 5, 'merge-blocked': 6 }[r.stage] || 3;
}

export function stageCell(W, r) {
  if (r.status !== 'done' && (!r.stage || r.stage === 'in progress')) return W.inProgress.toLowerCase();
  const i = stageIndex(r);
  const label = r.status === 'done' ? W.done : r.stage === 'spec ready' ? W.specReady : r.stage === 'verified' ? W.humanCheck : W.steps[i - 1];
  return `${'🟩'.repeat(i)}${'⬜'.repeat(6 - i)} ${label}`;
}

function agoText(W, ms) {
  if (ms == null) return '-';
  if (ms < 60 * 1000) return W.now;
  if (ms < 60 * 60 * 1000) return `${Math.floor(ms / 60000)}min`;
  if (ms < 2 * DAY) return `${Math.floor(ms / 3600000)}h`;
  return `${Math.floor(ms / DAY)}d`;
}

const hours = ms => {
  const h = ms / 3600000;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))}min` : h < 10 ? `${Math.round(h * 2) / 2}h`.replace('.', ',') : `${Math.round(h)}h`;
};

/**
 * Pace and estimate, without a date: build time of the done features per criterion of the PRD,
 * times the criteria left. The range comes from the fastest and the slowest feature measured.
 * Null when nothing can be measured yet.
 */
export function estimate(s) {
  const measured = s.features.filter(r => r.status === 'done' && r.buildMs && r.size);
  if (!measured.length) return null;
  const left = s.features.filter(r => r.status !== 'done');
  const leftSize = left.reduce((n, r) => n + (r.size || 0), 0);
  if (!leftSize) return null;
  const totalMs = measured.reduce((n, r) => n + r.buildMs, 0);
  const rate = totalMs / measured.reduce((n, r) => n + r.size, 0);
  const rates = measured.map(r => r.buildMs / r.size);
  const people = Math.max(1, s.people || 1);
  return {
    measured: measured.length, totalMs, eachMs: totalMs / measured.length, left: left.length, leftSize, people,
    ms: rate * leftSize, lowMs: Math.min(...rates) * leftSize, highMs: Math.max(...rates) * leftSize,
    confidence: measured.length < 4 ? 0 : measured.length < 8 ? 1 : 2,
  };
}

function paceLines(W, e) {
  return ['', `**⏱️ ${W.pace}**`, '', '| | |', '|---|---|',
    `| ${W.paceL} | ${W.paceV(e.measured, hours(e.totalMs), hours(e.eachMs))} |`,
    `| ${W.leftL} | ${W.leftV(e.left, e.leftSize)} |`,
    `| ${W.estimateL} | ${W.estimateV(hours(e.ms), e.people, hours(e.ms / e.people))} |`,
    `| ${W.rangeL} | ${W.rangeV(hours(e.lowMs), hours(e.highMs), W.conf[e.confidence], e.measured)} |`,
    '', `*${W.paceNote}*`];
}

const whoOf = r => r.status === 'done' ? r.doneBy || '-' : r.whoName || r.who || '-';

/** The facts both views need: groups, what was left behind, when a feature became ready. */
function facts(s) {
  const rows = s.features;
  const byId = Object.fromEntries(rows.map(r => [r.id, r]));
  const activeWaves = rows.filter(r => r.active).map(r => Number(r.wave) || 0);
  const front = activeWaves.length ? Math.max(...activeWaves) : -1;
  const behind = r => r.ready && !r.active && (Number(r.wave) || 0) < front;
  const readySince = r => r.depends_on.map(d => byId[d]?.doneAt).filter(Boolean).sort().at(-1) || null;
  const frees = r => rows.filter(x => x.depends_on.includes(r.id)).map(x => x.id);
  const missing = r => r.depends_on.filter(d => byId[d]?.status !== 'done');
  return { rows, behind, readySince, frees, missing };
}

/** "todas" when a list covers almost every other feature. */
const many = (W, ids, total, word) => ids.length >= Math.max(6, Math.ceil(0.75 * (total - 1))) ? word : ids.join(', ') || '-';

/** /status: the overview for whoever follows the project. */
export function overview(s, W = WORDS.en, nowTs = Date.now()) {
  const { rows, behind, readySince, frees } = facts(s);
  const doneN = rows.filter(r => r.status === 'done').length;
  const activeN = rows.filter(r => r.active).length;
  const out = [];
  if (s.title) out.push(`### ${s.title}`, '');
  out.push(`**${W.progress}** ${bar(doneN, activeN, rows.length)} **${doneN} ${W.of} ${rows.length} (${rows.length ? Math.round(100 * doneN / rows.length) : 0}%)**`, '');

  // Waves: one row each; the untouched waves at the end share one row.
  out.push(`| ${W.wave} | | |`, '|---|---|---|');
  const waves = [...new Set(rows.map(r => r.wave))];
  const touched = w => rows.some(r => r.wave === w && (r.status === 'done' || r.active || r.ready));
  let i = 0;
  while (i < waves.length) {
    let j = i;
    if (!touched(waves[i])) while (j + 1 < waves.length && !touched(waves[j + 1])) j++;
    const ws = rows.filter(r => waves.slice(i, j + 1).includes(r.wave));
    const d = ws.filter(r => r.status === 'done').length, a = ws.filter(r => r.active).length;
    const notes = [`${d} ${W.of} ${ws.length}${d === ws.length ? ' ✅' : ''}`];
    if (a) notes.push(W.active(a));
    for (const r of ws.filter(behind)) notes.push(W.behindShort(r.id));
    if (!d && !a && !ws.some(r => r.ready)) notes.push(W.waiting);
    out.push(`| ${i === j ? waves[i] : `${waves[i]} ${W.to} ${waves[j]}`} | ${bar(d, a, ws.length)} | ${notes.join(' · ')} |`);
    i = j + 1;
  }

  const e = estimate(s);
  if (e) out.push(...paceLines(W, e));

  const active = rows.filter(r => r.active);
  out.push('', `**🔨 ${W.inProgress}**`, '');
  if (!active.length) out.push(W.nothingActive);
  else {
    out.push(`| | ${W.id} | ${W.feature} | ${W.who} | ${W.stage} | ${W.ago} |`, '|---|---|---|---|---|---|');
    for (const r of active) {
      // Started, but a dependency is not done yet: it waits, it is not being built.
      const waits = (r.next || '').startsWith('waits for') && r.blockedBy?.length;
      const icon = waits ? '⏳' : /spec/.test(r.stage || '') ? '📝' : '🔨';
      const cell = waits ? `${stageCell(W, r)} · ${W.missing.toLowerCase()} ${list(W, r.blockedBy)}` : stageCell(W, r);
      out.push(`| ${icon} | ${r.id} | ${r.name} | ${whoOf(r)} | ${cell} | ${agoText(W, r.sinceTs ? nowTs - r.sinceTs : null)} |`);
    }
  }

  const attention = [];
  for (const r of rows.filter(behind)) {
    const f = frees(r);
    attention.push(W.behind(named(r), r.wave, dm(readySince(r)), f.length ? list(W, f) : ''));
  }
  for (const r of active) {
    if (r.lastTs && nowTs - r.lastTs > DAY) attention.push(W.stalled(named(r), Math.floor((nowTs - r.lastTs) / DAY), dm(isoOf(r.lastTs))));
    if (r.cycle >= 3) attention.push(W.cycle(named(r), r.cycle));
    if (r.status === 'fail') attention.push(W.failed(named(r)));
    if (r.status === 'merge-blocked') attention.push(W.blocked(named(r)));
  }
  for (const r of rows) if (r.mergedPr && r.status !== 'done') attention.push(W.merged(named(r), r.id, r.mergedPr));
  for (const q of s.openQuestions || []) attention.push(W.question(q.id, q.question, q.affects));
  out.push('', `**⚠️ ${W.attention}**`, '', ...(attention.length ? attention.map(a => `- ${a}`) : [W.nothingAttention]));

  const recent = rows.filter(r => r.status === 'done').sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || ''))).slice(0, 5);
  out.push('', `**✅ ${W.recent}**`, '');
  if (!recent.length) out.push(W.nothingDone);
  else {
    out.push(`| ${W.id} | ${W.feature} | ${W.who} | ${W.when} |`, '|---|---|---|---|');
    for (const r of recent) out.push(`| ${r.id} | ${r.name} | ${r.doneBy || '-'} | ${dm(r.doneAt) || '-'} |`);
  }

  const next = rows.filter(r => r.ready && !r.active && !behind(r));
  if (next.length) out.push('', `**⏭️ ${W.next}:** ${next.map(r => r.name).join(' · ')}`);
  if (s.releasable) out.push('', W.releasable);
  out.push('', W.more);
  return out.join('\n');
}

/** /status all: every feature, one table per wave; the waves that only wait share one table. */
export function byWave(s, W = WORDS.en) {
  const { rows, behind, frees, missing } = facts(s);
  const doneN = rows.filter(r => r.status === 'done').length;
  const activeN = rows.filter(r => r.active).length;
  const out = [];
  if (s.title) out.push(`### ${s.title}`, '');
  out.push(`**${W.progress}** ${bar(doneN, activeN, rows.length)} **${doneN} ${W.of} ${rows.length} (${rows.length ? Math.round(100 * doneN / rows.length) : 0}%)**`);
  const waves = [...new Set(rows.map(r => r.wave))];
  const onlyWaits = w => rows.filter(r => r.wave === w).every(r => r.status !== 'done' && !r.active && !r.ready);
  const order = r => r.status === 'done' ? 0 : r.active ? 1 : behind(r) ? 2 : r.ready ? 3 : 4;
  let i = 0;
  while (i < waves.length) {
    if (onlyWaits(waves[i])) {
      let j = i;
      while (j + 1 < waves.length && onlyWaits(waves[j + 1])) j++;
      const ws = rows.filter(r => waves.slice(i, j + 1).includes(r.wave));
      out.push('', `**${i === j ? `${W.wave} ${waves[i]}` : `${W.waves} ${waves[i]} ${W.to} ${waves[j]}`}** · ${W.waiting}`, '',
        `| | ${W.id} | ${W.feature} | ${W.wave} | ${W.missing} |`, '|---|---|---|---|---|');
      for (const r of ws) out.push(`| ⏳ | ${r.id} | ${r.name} | ${r.wave} | ${many(W, missing(r), rows.length, W.allOthers)} |`);
      i = j + 1;
      continue;
    }
    const ws = rows.filter(r => r.wave === waves[i]).sort((a, b) => order(a) - order(b));
    const d = ws.filter(r => r.status === 'done').length, a = ws.filter(r => r.active).length;
    out.push('', `**${W.wave} ${waves[i]}** · ${d} ${W.of} ${ws.length}${d === ws.length ? ' ✅' : ''}${a ? ` · ${W.active(a)}` : ''}`, '',
      `| | ${W.id} | ${W.feature} | ${W.who} | ${W.stage} | ${W.deps} | ${W.frees} |`, '|---|---|---|---|---|---|---|');
    for (const r of ws) {
      let icon = '⏳', stage = `${W.missing.toLowerCase()} ${list(W, missing(r))}`;
      if (r.status === 'done') { icon = '✅'; stage = stageCell(W, r); }
      else if (r.active) { icon = /spec/.test(r.stage || '') ? '📝' : '🔨'; stage = stageCell(W, r); }
      else if (behind(r)) { icon = '🕒'; stage = W.leftBehind; }
      else if (r.ready) { icon = '🟢'; stage = W.readyToStart; }
      const who = r.status === 'done' || r.active ? whoOf(r) : '-';
      out.push(`| ${icon} | ${r.id} | ${r.name} | ${who} | ${stage} | ${r.depends_on.join(', ') || '-'} | ${many(W, frees(r), rows.length, W.all)} |`);
    }
    i++;
  }
  if (s.releasable) out.push('', W.releasable);
  return out.join('\n');
}
