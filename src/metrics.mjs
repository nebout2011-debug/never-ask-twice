// Measured first-time vs repeat handling per repeated-issue group. Counts come from running the agents, never typed in.
// ponytail: rule-based simulation (no live customers); the counts measure what the agents ask/do given the data, not real-world time saved.
import { LocalMemory } from './memory.mjs';
import { IntakeAgent, DispatchAgent, FollowUpAgent } from './agents.mjs';

export const DEMO_APPROVER = 'demo-approver (simulated human)';

export async function runGroup(groupTickets, makeMemory = () => new LocalMemory()) {
  const first = groupTickets.find((t) => t.type === 'first-time');
  const repeat = groupTickets.find((t) => t.type === 'repeat');
  const mem = makeMemory();
  const intake = new IntakeAgent(mem), dispatch = new DispatchAgent(), follow = new FollowUpAgent(mem);

  const c1 = await intake.handle({ customer: first.customer, issue_text: first.issue });
  const p1 = dispatch.plan(c1);
  follow.record({ customer: first.customer, group_id: first.group_id, tried: [first.resolution], worked: first.status === 'resolved', promised: ['callback to confirm the fix held (synthetic demo)'] });
  const proposal = follow.learn({ group_id: first.group_id, source_ticket: first.id, issue: first.issue, fix: first.resolution, prior_attempts: [first.resolution], history: [{ id: first.id, date: first.opened }] });
  const memoryId = await mem.approve(proposal, DEMO_APPROVER);

  const c2 = await intake.handle({ customer: repeat.customer, issue_text: repeat.issue });
  const p2 = dispatch.plan(c2);
  return {
    group_id: first.group_id, service: first.service_line, memory_id: memoryId,
    first: { questions: c1.questions_asked.length, steps: p1.steps.length },
    repeat: { questions: c2.questions_asked.length, steps: p2.steps.length, trace: p2.trace, learned_by: c2.prior?.learned_by },
  };
}

export async function runAll(tickets, makeMemory) {
  const groups = [...new Set(tickets.filter((t) => t.type === 'repeat').map((t) => t.group_id))];
  const rows = [];
  for (const g of groups) rows.push(await runGroup(tickets.filter((t) => t.group_id === g), makeMemory));
  const sum = (f) => rows.reduce((n, r) => n + f(r), 0);
  const totals = { groups: rows.length, firstQuestions: sum((r) => r.first.questions), repeatQuestions: sum((r) => r.repeat.questions), firstSteps: sum((r) => r.first.steps), repeatSteps: sum((r) => r.repeat.steps) };
  return { rows, totals };
}
