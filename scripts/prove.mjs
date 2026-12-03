// Validates data/tickets.json. No network, no API key, zero dependencies.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { agentChecks } from '../src/checks.mjs';
import { runStory, STORY_GROUP, HUMAN } from '../src/story.mjs';
import { runAll } from '../src/metrics.mjs';
import { QUESTIONS } from '../src/agents.mjs';

export const REQUIRED = ['id', 'customer', 'service_line', 'group_id', 'type', 'first_ticket_id', 'opened', 'issue', 'resolution', 'status'];
const PHONE = /(\+?\d[\s.-]?)?(\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}/;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const STREET = /\b\d{1,6}\s+(?:[A-Za-z]+\s+){1,3}(?:st|street|ave|avenue|rd|road|blvd|boulevard|ln|lane|dr|drive|ct|court|way|pl|place)\b/i;

export function validate(tickets, { minTickets = 30, minGroups = 6 } = {}) {
  const errors = [];
  const byId = new Map(tickets.map((t) => [t.id, t]));
  if (tickets.length < minTickets) errors.push(`ticket count ${tickets.length} < ${minTickets}`);

  for (const t of tickets) {
    for (const f of REQUIRED) {
      if (!(f in t) || t[f] === undefined || (f !== 'first_ticket_id' && (t[f] === null || t[f] === ''))) errors.push(`${t.id ?? '?'}: missing ${f}`);
    }
    if (!['first-time', 'repeat'].includes(t.type)) errors.push(`${t.id}: bad type ${t.type}`);
    for (const [k, v] of Object.entries(t)) {
      if (typeof v !== 'string') continue;
      if (PHONE.test(v)) errors.push(`${t.id}.${k}: looks like a phone number`);
      if (EMAIL.test(v)) errors.push(`${t.id}.${k}: looks like an email`);
      if (STREET.test(v)) errors.push(`${t.id}.${k}: looks like a street address`);
    }
    if (t.type === 'repeat') {
      const f = byId.get(t.first_ticket_id);
      if (!f) errors.push(`${t.id}: first_ticket_id ${t.first_ticket_id} not found`);
      else if (f.type !== 'first-time' || f.group_id !== t.group_id) errors.push(`${t.id}: does not link to a first-time ticket in ${t.group_id}`);
    }
  }
  const repeatGroups = new Set(tickets.filter((t) => t.type === 'repeat').map((t) => t.group_id));
  if (repeatGroups.size < minGroups) errors.push(`repeated groups ${repeatGroups.size} < ${minGroups}`);
  const repeats = tickets.filter((t) => t.type === 'repeat').length;
  return { errors, counts: { tickets: tickets.length, repeatGroups: repeatGroups.size, repeats, firstTime: tickets.length - repeats } };
}

const ROOT = new URL('../', import.meta.url);
export async function demoChecks(tickets) {
  const out = [], add = (name, ok, detail = '') => out.push({ name, ok: !!ok, detail });
  const files = ['web/index.html', 'web/style.css', 'web/app.js', 'scripts/serve.mjs', 'src/story.mjs'];
  add('demo files exist', files.every((f) => existsSync(new URL(f, ROOT))), files.filter((f) => !existsSync(new URL(f, ROOT))).join(', '));
  const html = readFileSync(new URL('web/index.html', ROOT), 'utf8'), js = readFileSync(new URL('web/app.js', ROOT), 'utf8'), css = readFileSync(new URL('web/style.css', ROOT), 'utf8');
  add('demo page is offline: no external URLs or scripts', ![html, js, css].some((t) => /https?:\/\//.test(t)));
  const story = await runStory(tickets), { totals } = await runAll(tickets);
  const hookHtml = /<section id="hook"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
  const hookText = hookHtml.replace(/<[^>]*>/g, ' ');
  add('hook numbers are computed, not typed (no digits in hook markup)', /data-bind="hook\.first"/.test(hookHtml) && /data-bind="hook\.repeat"/.test(hookHtml) && !/\d/.test(hookText));
  const h = story.measured.hook;
  add('hook numbers match measured metrics', h.first === String(totals.firstQuestions / totals.groups) && h.repeat === String(totals.repeatQuestions / totals.groups) && story.measured.totals.firstQuestions === totals.firstQuestions, `${h.first} questions first time, ${h.repeat} on the repeat`);
  const r = story.returns, f = story.failures;
  add('story: first ticket finds nothing and asks everything', story.arrive.matches === 0 && story.arrive.questions.length === Object.keys(QUESTIONS).length && story.arrive.questions.length === Number(story.measured.hook.first));
  add('story: save refused before approval, saved only after', !!story.refused.directSave && !!story.refused.anonymousApprove && story.refused.visibleToOthers === 0 && story.approved.approved_by === HUMAN);
  add('story: different agent retrieves the fix with full trace', r.found && r.reader !== r.learned_by && r.trace.group_id === STORY_GROUP && r.trace.source_ticket === story.ids.first && r.trace.approved_by === HUMAN && String(r.questions.length) === story.measured.hook.repeat, `${r.learned_by} learned, ${r.reader} reused`);
  add('story: failure cases (unknown, unapproved, no trace) all handled', f.unknown.matches === 0 && f.unknown.questions.length === Object.keys(QUESTIONS).length && !!f.unapproved.directSave && f.unapproved.visibleToOthers === 0 && f.noTrace.raw_hits === 1 && f.noTrace.usable === 0 && !!f.noTrace.dispatchRefusal);
  const readme = readFileSync(new URL('README.md', ROOT), 'utf8'), t = story.measured.totals;
  add('README numbers match the measured demo', readme.includes(`| questions asked | ${t.firstQuestions} | ${t.repeatQuestions} |`) && readme.includes(`| steps taken | ${t.firstSteps} | ${t.repeatSteps} |`) && readme.includes(`${h.first} questions the first time.`) && readme.includes(`${h.repeat} on the repeat.`), `${t.firstQuestions}->${t.repeatQuestions} questions, ${t.firstSteps}->${t.repeatSteps} steps`);
  const ignored = readFileSync(new URL('.gitignore', ROOT), 'utf8').split('\n').map((l) => l.trim());
  add('submission files present: LICENSE, video script, .gitignore covers .env* and node_modules, no stray .env.local', ['LICENSE', 'docs/video-script.md'].every((f) => existsSync(new URL(f, ROOT))) && ignored.includes('.env') && ignored.includes('.env.*') && ignored.includes('node_modules/') && !existsSync(new URL('.env.local', ROOT)));
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { tickets } = JSON.parse(readFileSync(new URL('../data/tickets.json', import.meta.url), 'utf8'));
  const { errors, counts } = validate(tickets);
  if (errors.length) { console.error('FAIL\n' + errors.map((e) => ' - ' + e).join('\n')); process.exit(1); }
  console.log(`PASS  ${counts.tickets} synthetic tickets (${counts.firstTime} first-time, ${counts.repeats} repeat) across ${counts.repeatGroups} repeated-issue groups`);
  console.log('PASS  every repeat links to a first-time ticket in its group');
  console.log('PASS  all required fields present; no phone/email/street-address patterns found');
  const { checks, totals } = await agentChecks(tickets);
  for (const c of checks) console.log((c.ok ? 'PASS  ' : 'FAIL  ') + c.name + (c.detail ? ' (' + c.detail + ')' : ''));
  const demo = await demoChecks(tickets);
  for (const c of demo) console.log((c.ok ? 'PASS  ' : 'FAIL  ') + c.name + (c.detail ? ' (' + c.detail + ')' : ''));
  if ([...checks, ...demo].some((c) => !c.ok)) process.exit(1);
  console.log('MEASURED  questions ' + totals.firstQuestions + ' -> ' + totals.repeatQuestions + ', steps ' + totals.firstSteps + ' -> ' + totals.repeatSteps + ' (first-time -> repeat, ' + totals.groups + ' groups)');
}
