#!/usr/bin/env node
// UserPromptSubmit hook: reminds the model, on every user message, of the conversation
// and document languages set in AGENTS.md "## Language". Skills are written in English;
// without this reminder a model tends to follow the skill's language instead of the rule.
// Prints nothing when the section is missing or still "<to be defined>".
'use strict';
const fs = require('fs');
const path = require('path');

function readLanguages(agentsText) {
  const section = /^## Language\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(agentsText || '');
  if (!section) return null;
  const pick = re => {
    const m = re.exec(section[1]);
    const v = m && m[1].trim();
    return v && !/to be defined/i.test(v) ? v : null;
  };
  const conversation = pick(/^- Conversation[^:]*:\s*\*\*(.+?)\*\*/m);
  const documents = pick(/^- Generated documents[^:]*:\s*\*\*(.+?)\*\*/m);
  if (!conversation && !documents) return null;
  return { conversation, documents };
}

function reminder(langs) {
  if (!langs) return '';
  const parts = [];
  if (langs.conversation) parts.push(`talk with the user in ${langs.conversation}, including questions, options of the question tool, summaries and approval requests`);
  if (langs.documents) parts.push(`write generated documents in ${langs.documents}`);
  return `Project language (AGENTS.md "## Language"): ${parts.join('; ')}. Commit messages stay in English. This holds even when a skill is written in another language.`;
}

if (require.main === module) {
  const dir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let text = '';
  try { text = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8'); } catch { /* no AGENTS.md: say nothing */ }
  const out = reminder(readLanguages(text));
  if (out) process.stdout.write(out + '\n');
  process.exit(0);
}

module.exports = { readLanguages, reminder };
