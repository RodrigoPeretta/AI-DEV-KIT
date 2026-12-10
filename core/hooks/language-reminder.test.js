// Tests for language-reminder. Run: node core/hooks/language-reminder.test.js
'use strict';
const { readLanguages, reminder } = require('./language-reminder');

const set = `# AGENTS\n\n## Language\n\n- Conversation with the user (questions): **Portuguese (pt-BR)**\n- Generated documents (PRD): **Portuguese (pt-BR)**\n- Commit messages: **English**, always.\n\n## Working mode\n- Conversation: **Klingon**\n`;
const undefinedLang = set.replace(/\*\*Portuguese \(pt-BR\)\*\*/g, '**<to be defined>**');
const crlf = set.replace(/\n/g, '\r\n');

let failed = 0;
const ok = (name, cond) => { if (!cond) { failed++; console.log('FAIL', name); } else console.log('ok  ', name); };

const l = readLanguages(set);
ok('reads conversation language', l && l.conversation === 'Portuguese (pt-BR)');
ok('reads document language', l && l.documents === 'Portuguese (pt-BR)');
ok('ignores lines of later sections', !/Klingon/.test(reminder(l)));
ok('reminder mentions question options', /question tool/.test(reminder(l)));
ok('to be defined: silent', reminder(readLanguages(undefinedLang)) === '');
ok('no section: silent', reminder(readLanguages('# AGENTS\n')) === '');
ok('no file: silent', reminder(readLanguages('')) === '');
ok('CRLF file', (readLanguages(crlf) || {}).conversation === 'Portuguese (pt-BR)');

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all passed');
