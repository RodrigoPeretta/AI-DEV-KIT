#!/usr/bin/env node
// Checks a contract.md before the user approves it: size, repeated IDs, and that the
// Coverage table and the items match. Usage:
//   node .claude/skills/spec-writer/scripts/contract-check.mjs docs/F02-x/contract.md
// Exit codes: 0 = fine, 1 = something to fix, 2 = the file cannot be read.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MAX_ITEMS = 40;
const ID = /\b(?:SVC|API|CLI|UI|WRK|EVT|E2E|MAN)-[A-Z0-9]+(?:-[A-Z0-9]+)*-\d{2,}\b/g;

export function checkContract(text) {
  const t = String(text).replace(/\r\n/g, '\n');
  const items = [...t.matchAll(/^#{3,5}\s+`?([A-Z0-9]+(?:-[A-Z0-9]+)+)`?\s*:/gm)].map(m => m[1]).filter(id => id.match(ID)?.[0] === id);
  const coverage = /^## Coverage\b[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(t)?.[1] ?? null;
  const problems = [];
  const repeated = [...new Set(items.filter((id, i) => items.indexOf(id) !== i))];
  if (repeated.length) problems.push(`repeated item IDs: ${repeated.join(', ')}`);
  if (!items.length) problems.push('no item found (expected headings like "#### `API-LOGIN-01`: label")');
  if (coverage === null) problems.push('no "## Coverage" section');
  else {
    const rows = coverage.split('\n').filter(l => /^\s*\|/.test(l)).slice(2);
    const cited = new Set(coverage.match(ID) || []);
    const unknown = [...cited].filter(id => !items.includes(id));
    const uncovered = items.filter(id => !cited.has(id));
    const empty = rows.map(r => r.split(/(?<!\\)\|/).slice(1, -1).map(c => c.trim())).filter(c => /^[-–—]?$/.test(c[c.length - 1] ?? '')).map(c => c[0]);
    if (unknown.length) problems.push(`cited in Coverage but not written: ${unknown.join(', ')}`);
    if (uncovered.length) problems.push(`items that no requirement asks for: ${uncovered.join(', ')}`);
    if (empty.length) problems.push(`requirements with no item and no reason: ${empty.join(' / ')}`);
  }
  const count = new Set(items).size;
  const reason = /^Size:\s*\d+ items?\s*\((.{10,})\)\s*$/mi.exec(t)?.[1] ?? null;
  if (count > MAX_ITEMS && !reason) {
    problems.push(`${count} items, more than ${MAX_ITEMS}: join items, split the feature, or justify under the title with "Size: ${count} items (<reason>)"`);
  }
  const surfaces = {};
  for (const id of new Set(items)) surfaces[id.split('-')[0]] = (surfaces[id.split('-')[0]] || 0) + 1;
  return { count, surfaces, reason, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let text;
  try { text = fs.readFileSync(process.argv[2], 'utf8'); } catch (e) { console.error(`cannot read the contract: ${e.message}`); process.exit(2); }
  const r = checkContract(text);
  console.log(`${r.count} items (${Object.entries(r.surfaces).map(([s, n]) => `${s} ${n}`).join(', ')})${r.reason ? `; size justified: ${r.reason}` : ''}`);
  for (const p of r.problems) console.log(`FIX  ${p}`);
  if (!r.problems.length) console.log('contract ok');
  process.exit(r.problems.length ? 1 : 0);
}
