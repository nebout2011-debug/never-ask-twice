import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LocalMemory, MekoMemory, GatedMemory, ApprovalError, parseFixText, formatFixText, hasTrace } from '../src/memory.mjs';
import { IntakeAgent, DispatchAgent, FollowUpAgent } from '../src/agents.mjs';
import { runAll } from '../src/metrics.mjs';
import { agentChecks } from '../src/checks.mjs';

const tickets = JSON.parse(readFileSync(new URL('../data/tickets.json', import.meta.url), 'utf8')).tickets;
const FIX = { group_id: 'G-X', source_ticket: 'T-1', issue: 'Kitchen circuit breaker trips when microwave and toaster run together', fix: 'Add dedicated 20A circuit.' };
// Exact text saved to Meko in Session 1 (docs/meko-proof.md)
const S1 = 'Synthetic repeated issue G-ELEC-BREAKER (electrical): Kitchen circuit breaker trips when the microwave and toaster run together (also after a new air fryer was added). Root cause: a shared 15A kitchen circuit is overloaded. Fix: add a dedicated 20A appliance circuit and label the panel. Resetting the breaker does not hold, so if a customer reports this again, check for the dedicated 20A circuit first. History for the synthetic customer "Tessaly Brandt Residence": first-time ticket T-1009 (2026-02-03), repeats T-1010 (2026-04-11) and T-1011 (2026-06-27). Synthetic demo data, human-approved.';

test('unapproved fix is refused and not retrievable', async () => {
  const m = new LocalMemory(); const id = new FollowUpAgent(m).learn(FIX);
  assert.throws(() => m.save(FIX), ApprovalError);
  await assert.rejects(m.approve(id, ''), ApprovalError);
  await assert.rejects(m.approve('P-99', 'someone'), ApprovalError);
  assert.equal((await m.search(FIX.issue)).length, 0);
});

test('approved fix learned by followup is reused by a DIFFERENT agent (intake) with a trace', async () => {
  const m = new LocalMemory(); const f = new FollowUpAgent(m);
  await m.approve(f.learn(FIX), 'Test Human');
  const intake = new IntakeAgent(m);
  const ctx = await intake.handle({ customer: 'c', issue_text: FIX.issue });
  assert.notEqual(ctx.prior.learned_by, intake.name);
  assert.deepEqual(ctx.trace, { memory_id: 'L-1', group_id: 'G-X', source_ticket: 'T-1', approved_by: 'Test Human' });
  assert.equal(new DispatchAgent().plan(ctx).reused_fix, FIX.fix);
});

test('no trace, no reuse', async () => {
  class Bad extends GatedMemory { async _find() { return [{ group_id: 'G-X', fix: 'f', issue: 'i' }]; } }
  assert.equal((await new Bad().search('i')).length, 0);
  assert.throws(() => new DispatchAgent().plan({ prior: { fix: 'f' }, trace: null }), /without a trace/);
  assert.equal(hasTrace({ memory_id: 'a', group_id: 'b', source_ticket: 'c', approved_by: ' ' }), false);
});

test('intake searches memory BEFORE asking, and asks only what is missing', async () => {
  const m = new LocalMemory(); await m.approve(new FollowUpAgent(m).learn({ ...FIX, prior_attempts: ['x'], history: [{ id: 'T-1', date: '2026-01-01' }] }), 'h');
  const order = []; const spy = { search: async (q) => { order.push('search'); return m.search(q); } };
  const ctx = await new IntakeAgent(spy).handle({ customer: 'c', issue_text: FIX.issue });
  assert.equal(order[0], 'search');
  assert.deepEqual(ctx.questions_asked, ['when_started', 'equipment_details']);
  const none = await new IntakeAgent(new LocalMemory()).handle({ customer: 'c', issue_text: FIX.issue });
  assert.equal(none.questions_asked.length, 5);
});

test('followup remembers what was tried, what worked, what was promised', () => {
  const f = new FollowUpAgent(new LocalMemory());
  f.record({ customer: 'c', group_id: 'G-X', tried: ['a'], worked: true, promised: ['callback'] });
  assert.deepEqual(f.history('c'), [{ customer: 'c', group_id: 'G-X', tried: ['a'], worked: true, promised: ['callback'] }]);
});

test('every group retrieves only its own fix (no cross-group leakage)', async () => {
  const { rows } = await runAll(tickets);
  assert.equal(rows.length, 8);
  for (const r of rows) assert.equal(r.repeat.trace.group_id, r.group_id);
});

test('measured totals are consistent with rows', async () => {
  const { rows, totals } = await runAll(tickets);
  assert.equal(totals.firstQuestions, rows.reduce((n, r) => n + r.first.questions, 0));
  assert.ok(totals.repeatQuestions < totals.firstQuestions && totals.repeatSteps < totals.firstSteps);
});

test('Meko parser reads the real Session 1 memory text', () => {
  const p = parseFixText(S1);
  assert.equal(p.group_id, 'G-ELEC-BREAKER'); assert.equal(p.source_ticket, 'T-1009');
  assert.equal(p.approved_by, 'human-approved'); assert.equal(p.fix, 'add a dedicated 20A appliance circuit and label the panel');
  assert.equal(parseFixText('unrelated memory'), null);
});

test('Meko adapter: context_search read path returns a traced hit; write only via memory_add after approve', async () => {
  const calls = [];
  const t = async (tool, args) => { calls.push([tool, args]); return tool === 'context_search' ? { results: { memory: [{ id: 'm-46a7', memory: S1, agent_id: 'claude_code', raw_similarity_score: 0.83 }] } } : { results: [{ id: 'm-new' }] }; };
  const ids = { conversation_id: 'c', agent_id: 'a', datapack_id: 'd' };
  const mk = new MekoMemory(t, ids);
  const [hit] = await mk.search('breaker keeps tripping again');
  assert.equal(hit.group_id, 'G-ELEC-BREAKER'); assert.ok(hasTrace(hit));
  assert.deepEqual(calls.map((c) => c[0]), ['context_search']);
  const pid = mk.propose(FIX, 'followup'); assert.equal(calls.length, 1); // propose never touches Meko
  await mk.approve(pid, 'Test Human');
  assert.equal(calls[1][0], 'memory_add'); assert.match(calls[1][1].text, /Human-approved by Test Human/);
  assert.deepEqual(parseFixText(formatFixText({ ...FIX, approved_by: 'Test Human' })).group_id, 'G-X');
});

test('prove agent checks all pass', async () => { assert.ok((await agentChecks(tickets)).checks.every((c) => c.ok)); });
