import { readFileSync } from 'node:fs';
import { runAll } from '../src/metrics.mjs';

const { tickets } = JSON.parse(readFileSync(new URL('../data/tickets.json', import.meta.url), 'utf8'));
const { rows, totals: t } = await runAll(tickets);
const pad = (s, n) => String(s).padEnd(n);
console.log('Never Ask Twice: first-time vs repeat handling (synthetic data, rule-based agents, local memory)\n');
console.log(pad('group', 18) + pad('svc', 12) + pad('Q first', 9) + pad('Q repeat', 10) + pad('steps first', 13) + pad('steps repeat', 14) + 'reused from');
for (const r of rows) console.log(pad(r.group_id, 18) + pad(r.service, 12) + pad(r.first.questions, 9) + pad(r.repeat.questions, 10) + pad(r.first.steps, 13) + pad(r.repeat.steps, 14) + `${r.repeat.trace.source_ticket} (${r.repeat.trace.memory_id}, by ${r.repeat.learned_by})`);
const pct = (a, b) => Math.round(((a - b) / a) * 100);
console.log(`\nTOTAL over ${t.groups} groups`);
console.log(`  questions asked: ${t.firstQuestions} first-time -> ${t.repeatQuestions} repeat (${t.firstQuestions - t.repeatQuestions} fewer, ${pct(t.firstQuestions, t.repeatQuestions)}%)`);
console.log(`  steps taken:     ${t.firstSteps} first-time -> ${t.repeatSteps} repeat (${t.firstSteps - t.repeatSteps} fewer, ${pct(t.firstSteps, t.repeatSteps)}%)`);
console.log('\nNote: approval in this demo is simulated; counts measure agent behavior on synthetic data, not real customers.');
