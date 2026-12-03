// Session 2 checks, shared by `npm run prove` and the tests.
import { LocalMemory, MekoMemory, MEKO_TOOL_MAP, hasTrace, ApprovalError } from './memory.mjs';
import { IntakeAgent, FollowUpAgent } from './agents.mjs';
import { runAll } from './metrics.mjs';

const FIX = { group_id: 'G-TEST', source_ticket: 'T-1', issue: 'Kitchen sink drains slowly', fix: 'Cleared trap.' };

export async function agentChecks(tickets) {
  const out = [];
  const add = (name, ok, detail = '') => out.push({ name, ok: !!ok, detail });

  // 1. approval gate
  const m = new LocalMemory(); const f = new FollowUpAgent(m);
  const pid = f.learn(FIX);
  add('approval gate: unapproved fix is not retrievable', (await m.search(FIX.issue)).length === 0 && m.pendingCount() === 1);
  let refused = 0;
  for (const fn of [() => m.save(FIX), () => m.approve(pid, ''), () => m.approve(pid, '   ')]) { try { await fn(); } catch (e) { if (e instanceof ApprovalError) refused++; } }
  add('approval gate: direct save and anonymous approval refused', refused === 3 && (await m.search(FIX.issue)).length === 0);

  // 2. cross-agent reuse
  await m.approve(pid, 'test-human');
  const ctx = await new IntakeAgent(m).handle({ customer: 'x', issue_text: FIX.issue });
  add('cross-agent reuse: intake reuses fix learned by followup', ctx.prior?.learned_by === 'followup' && ctx.prior.fix === FIX.fix);

  // 3+4. metrics over all groups
  const { rows, totals } = await runAll(tickets);
  add('trace present on every reuse', rows.every((r) => hasTrace({ ...r.repeat.trace }) && r.repeat.learned_by === 'followup'), `${rows.length}/${rows.length} groups`);
  add('repeat asks fewer questions than first-time in every group', rows.every((r) => r.repeat.questions < r.first.questions), `${totals.repeatQuestions} vs ${totals.firstQuestions}`);

  // 5. Meko adapter maps to the documented tools, and only writes after approval
  const calls = [];
  const fake = async (tool, args) => { calls.push(tool); return tool === 'memory_add' ? { results: [{ id: 'mk-1' }] } : { results: { memory: [] } }; };
  const mk = new MekoMemory(fake, { conversation_id: 'c', agent_id: 'a', datapack_id: 'd' });
  const p = mk.propose(FIX, 'followup'); await mk.search(FIX.issue);
  const before = calls.join(',');
  await mk.approve(p, 'test-human');
  add('meko adapter: context_search to read, memory_add only after approve', before === MEKO_TOOL_MAP.search && calls.join(',') === `${MEKO_TOOL_MAP.search},${MEKO_TOOL_MAP.approve}`);
  return { checks: out, rows, totals };
}
