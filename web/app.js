// Runs the real src/ modules in the browser against the local in-memory store. No network beyond the local server.
import { createStory, measure } from '/src/story.mjs';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const ul = (items) => { const u = el('ul'); items.forEach((i) => u.append(el('li', '', i))); return u; };
const LABEL = { describe_symptom: 'What is happening?', when_started: 'When did it start?', what_tried_before: 'What has been tried before?', equipment_details: 'What equipment is involved?', previous_visits: 'Have we been out before?' };
const STEP = { apply_prior_fix: 'Apply the prior fix', verify_fix: 'Verify it', escalate_root_cause_review: 'Escalate for root-cause review', diagnose_onsite: 'Diagnose on site', identify_root_cause: 'Find the root cause', apply_fix: 'Apply a fix', submit_fix_for_approval: 'Submit the fix for approval' };
const NAME = { intake: 'intake', dispatch: 'dispatch', followup: 'follow-up' };
const q = (list) => list.map((k) => LABEL[k]);

function reveal(id) {
  const s = $(id); s.hidden = false;
  s.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  s.querySelector('h2').focus({ preventScroll: true });
}
function ticketCard(t, note) {
  const c = el('div'); c.append(el('p', 'label', `Synthetic ticket ${t.id} · ${t.opened}`), el('p', '', `${t.customer} (${t.service_line})`), el('p', '', note));
  return c;
}
function dl(pairs) { const d = el('dl'); pairs.forEach(([k, v]) => { d.append(el('dt', '', k), el('dd', '', v)); }); return d; }
const say = (box, ...nodes) => box.replaceChildren(...nodes);
const nums = (a, b) => { const n = el('p', 'n'); n.append(el('span', 'a', String(a)), ' → ', el('span', 'b', String(b))); return n; };

async function main() {
  const tickets = (await (await fetch('/data/tickets.json')).json()).tickets;
  const m = await measure(tickets);
  const get = (path) => path.split('.').reduce((o, k) => o[k], { hook: m.hook });
  document.querySelectorAll('[data-bind]').forEach((n) => { n.textContent = get(n.dataset.bind); });
  const story = createStory(tickets);
  $('start').disabled = false;

  $('start').onclick = () => { $('s1-ticket').replaceChildren(ticketCard(story.first, `Customer says: "${story.first.customer_note}". ${story.first.issue}.`)); reveal('s1'); };

  $('s1-run').onclick = async (e) => {
    e.target.disabled = true;
    const r = await story.arrive();
    say($('s1-out'), el('p', 'refuse', `The ${NAME[r.agent]} agent searched memory before asking anything: ${r.matches} matches.`), el('p', '', `Nothing known yet, so it asks all ${r.questions.length} questions:`), ul(q(r.questions)));
    $('s1-next').hidden = false; $('s1-next').focus();
  };
  $('s1-next').onclick = () => {
    const p = story.propose();
    $('s2-fix').replaceChildren(el('p', 'label', `Proposed by the ${NAME[p.learned_by]} agent after the job`), el('p', '', p.fix.fix), dl([['Group', p.fix.group_id], ['Source ticket', p.fix.source_ticket]]));
    reveal('s2');
  };

  $('s2-try').onclick = async () => {
    const r = await story.tryUnapproved();
    say($('s2-out'), el('p', 'refuse', `Save without approval: refused. "${r.directSave}"`), el('p', 'refuse', `Approve with no named human: refused. "${r.anonymousApprove}"`), el('p', '', `Other agents can find this fix right now: ${r.visibleToOthers} matches.`));
  };
  $('s2-approve').onclick = async () => {
    $('s2-approve').disabled = $('s2-try').disabled = true;
    const r = await story.approve();
    const b = $('s2-badge'); b.className = 'badge saved'; b.textContent = 'Saved to shared memory';
    say($('s2-out'), el('p', 'good', 'A human approved it, and only then was it saved.'), dl([['Memory id', r.memory_id], ['Approved by', r.approved_by]]));
    $('s2-next').hidden = false; $('s2-next').focus();
  };
  $('s2-next').onclick = () => { $('s3-ticket').replaceChildren(ticketCard(story.repeat, `Customer says: "${story.repeat.customer_note}".`)); reveal('s3'); };

  $('s3-run').onclick = async (e) => {
    e.target.disabled = true;
    const r = await story.returns();
    if (!r.found) { say($('s3-out'), el('p', 'refuse', 'Nothing found in memory.')); return; }
    say($('s3-out'),
      el('p', 'good', `The ${NAME[r.reader]} agent searched memory first, and found the fix the ${NAME[r.learned_by]} agent saved.`),
      el('p', '', r.fix),
      el('p', 'label', 'Decision trace'),
      dl([['Group', r.trace.group_id], ['Source ticket', r.trace.source_ticket], ['Approved by', r.trace.approved_by], ['Marker', 'human-approved'], ['Memory id', r.trace.memory_id], ['Learned by', NAME[r.learned_by]], ['Read by', NAME[r.reader]]]),
      el('p', 'label', `Already known, not asked (${r.from_memory.length})`), ul(q(r.from_memory)),
      el('p', 'label', `Still asks (${r.questions.length})`), ul(q(r.questions)),
      el('p', 'label', 'Next steps'), ul(r.plan.map((s) => STEP[s])),
      el('p', 'label', 'Follow-up log: what was tried, what worked, what was promised'),
      ul(r.log.map((l) => `Tried: ${l.tried.join('; ')} · Worked: ${l.worked ? 'yes' : 'no'} · Promised: ${l.promised.join('; ') || 'nothing'}`)));
    $('s3-next').hidden = false; $('s3-next').focus();
  };
  $('s3-next').onclick = () => {
    const { rows, totals: t } = m;
    const pct = (a, b) => Math.round(((a - b) / a) * 100);
    const out = $('s4-out'); out.replaceChildren();
    const cmp = el('div', 'cmp');
    for (const [label, a, b] of [['questions', t.firstQuestions, t.repeatQuestions], ['steps', t.firstSteps, t.repeatSteps]]) {
      const c = el('div', 'card'); c.append(el('p', 'label', `${label} in total`), nums(a, b),el('p', '', `${a - b} fewer (${pct(a, b)}%)`));
      const bar = (n, cls) => { const w = el('div', 'bar ' + cls); const s = el('span'); w.append(s); requestAnimationFrame(() => { s.style.width = (n / a) * 100 + '%'; }); return w; };
      const lg = el('p', 'legend'); const k1 = el('span', 'k'), k2 = el('span', 'k'); k1.append(el('span', 'dot'), 'first time'); k2.append(el('span', 'dot r'), 'repeat'); lg.append(k1, k2);
      c.append(bar(a, ''), bar(b, 'r'), lg);
      cmp.append(c);
    }
    const tbl = el('table'); tbl.innerHTML = '';
    const head = el('tr'); ['Group', 'Questions', 'Steps'].forEach((h, i) => head.append(Object.assign(el('th', i ? 'n' : '', h), { scope: 'col' })));
    tbl.append(el('caption', 'label', 'First-time → repeat, per group')); tbl.append(head);
    for (const r of rows) { const tr = el('tr'); tr.append(el('td', '', r.group_id), el('td', 'n', `${r.first.questions} → ${r.repeat.questions}`), el('td', 'n', `${r.first.steps} → ${r.repeat.steps}`)); tbl.append(tr); }
    out.append(cmp, tbl); reveal('s4');
  };
  $('s4-next').onclick = () => reveal('s5');

  $('s5-run').onclick = async (e) => {
    e.target.disabled = true;
    const f = await story.failures();
    say($('s5-out'),
      el('p', 'label', 'Unknown issue'), el('p', 'refuse', `"${f.unknown.issue}": ${f.unknown.matches} matches in memory, so it asks all ${f.unknown.questions.length} questions. No guessing.`),
      el('p', 'label', 'Unapproved fix'), el('p', 'refuse', `Proposed fix for "${f.unapproved.issue}" was refused: "${f.unapproved.directSave}". Visible to other agents: ${f.unapproved.visibleToOthers}.`),
      el('p', 'label', 'Memory hit with no trace'), el('p', 'refuse', `Memory returned ${f.noTrace.raw_hits} hit with no approval marker. Usable: ${f.noTrace.usable}. It asks all ${f.noTrace.questions.length} questions. Dispatch refuses: "${f.noTrace.dispatchRefusal}".`));
    $('prove').hidden = false;
  };
}
main().catch((e) => { $('hook-note').textContent = 'Could not load demo data: ' + e.message; });
