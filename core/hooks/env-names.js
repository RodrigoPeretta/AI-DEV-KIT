#!/usr/bin/env node
// Lists the variables of the project's env files: name and "filled" or "empty". The value is
// shown only when it cannot be a secret: true/false, a port, or a local address, and never
// under a name that sounds like one.
// Usage: node .claude/hooks/env-names.js [file ...]   (default: every .env* in the project root)
'use strict';
const fs = require('fs');
const path = require('path');

const SECRET_NAME = /pass|pwd|senha|secret|key|token|pin|credential|auth/i;
const HARMLESS = /^(true|false|\d{1,5}|https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?\/?)$/i;

/** [{ name, filled, shown }]. Lines of a multi-line value are never reported, not even as a name. */
function readNames(text) {
  const found = new Map();
  let closing = null;
  for (const line of String(text).split(/\r?\n/)) {
    if (closing) { if (line.includes(closing)) closing = null; continue; }
    const m = /^\s*(?:export\s+)?([A-Za-z_][\w.-]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    const quote = /^["'`]/.exec(m[2])?.[0];
    if (quote && !m[2].slice(1).includes(quote)) closing = quote;
    const value = quote ? m[2].slice(1).replace(new RegExp(`${quote}.*$`), '') : m[2].replace(/(^|\s)#.*$/, '');
    const harmless = !closing && HARMLESS.test(value.trim()) && !SECRET_NAME.test(m[1]);
    found.set(m[1], { filled: Boolean(closing || value.trim()), shown: harmless ? value.trim() : null });
  }
  return [...found].map(([name, state]) => ({ name, ...state }));
}

function report(root, files) {
  const list = files.length ? files : fs.readdirSync(root).filter(f => /^\.env(\.|$)/.test(f)).sort();
  if (!list.length) return 'No .env file in the project root.';
  const parts = list.map(file => {
    let text;
    try { text = fs.readFileSync(path.resolve(root, file), 'utf8'); } catch { return `${file}: not found`; }
    const names = readNames(text);
    return [`${file}:`, ...(names.length ? names.map(n => `  ${n.name}: ${n.shown ?? (n.filled ? 'filled' : 'empty')}`) : ['  (no variables)'])].join('\n');
  });
  return parts.join('\n');
}

module.exports = { readNames, report };

if (require.main === module) console.log(report(process.env.CLAUDE_PROJECT_DIR || process.cwd(), process.argv.slice(2)));
