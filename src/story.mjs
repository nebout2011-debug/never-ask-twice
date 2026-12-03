// The guided demo story as plain steps. The web page calls these on clicks; prove/tests call runStory().
// Browser-safe: no node imports.
import { LocalMemory, GatedMemory } from './memory.mjs';
import { IntakeAgent, DispatchAgent, FollowUpAgent } from './agents.mjs';
import { runAll } from './metrics.mjs';

export const STORY_GROUP = 'G-ELEC-BREAKER';
export const HUMAN = 'demo-human (clicked Approve)';
export const UNKNOWN_ISSUE = 'Garage door opener hums but the door will not lift';

const fixFrom = (t) => ({ group_id: t.group_id, source_ticket: t.id, issue: t.issue, fix: t.resolution, prior_attempts: [t.resolution], history: [{ id: t.id, date: t.opened }] });
const range = (xs) => (Math.min(...xs) === Math.max(...xs) ? String(xs[0]) : `${Math.min(...xs)}-${Math.max(...xs)}`);
const msg = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };

// Every number the hook shows comes from here.
export async function measure(tickets) {
  const { rows, totals } = await runAll(tickets);
  const hook = { first: range(rows.map((r) => r.first.questions)), repeat: range(rows.map((r) => r.repeat.questions)), groups: totals.groups, tickets: tickets.length };
  return { rows, totals, hook };
}

class UntracedMemory extends GatedMemory { // simulates a store returning a hit with no approval marker
  async _find() { return [{ memory_id: 'X-1', group_id: STORY_GROUP, source_ticket: 'T-0', issue: UNKNOWN_ISSUE, fix: 'unverified fix', prior_attempts: [], history: [] }]; }
}

export function createStory(tickets, groupId = STORY_GROUP) {
  const g = tickets.filter((t) => t.group_id === groupId);
  const first = g.find((t) => t.type === 'first-time'), repeat = g.find((t) => t.type === 'repeat');
  const mem = new LocalMemory();
  const intake = new IntakeAgent(mem), dispatch = new DispatchAgent(mem), followup = new FollowUpAgent(mem);
  const fix = fixFrom(first);
  let proposalId = null;
  return {
    first, repeat, fix,
    // a. first ticket: intake searches, finds nothing, asks everything
    async arrive() {
      const ctx = await intake.handle({ customer: first.customer, issue_text: first.issue });
      return { agent: intake.name, matches: ctx.prior ? 1 : 0, questions: ctx.questions_asked, plan: dispatch.plan(ctx).steps };
    },
    // b. fix proposed (pending), refused without approval, saved only after a human approves
    propose() {
      followup.record({ customer: first.customer, group_id: first.group_id, tried: [first.resolution], worked: first.status === 'resolved', promised: ['callback to confirm the fix held (synthetic demo)'] });
      proposalId = dispatch.learn(fix);
      return { id: proposalId, fix, learned_by: dispatch.name };
    },
    async tryUnapproved() {
      return { directSave: await msg(() => mem.save(fix)), anonymousApprove: await msg(() => mem.approve(proposalId, '')), visibleToOthers: (await mem.search(first.issue)).length };
    },
    async approve() { return { memory_id: await mem.approve(proposalId, HUMAN), approved_by: HUMAN }; },
    // c. issue returns: a DIFFERENT agent (follow-up) searches first
    async returns() {
      const ctx = await followup.handleReturn({ customer: repeat.customer, issue_text: repeat.issue });
      if (!ctx.prior) return { found: false, questions: ctx.questions_asked };
      return { found: true, reader: followup.name, learned_by: ctx.prior.learned_by, fix: ctx.prior.fix, trace: ctx.trace, from_memory: ctx.from_memory, questions: ctx.questions_asked, plan: dispatch.plan(ctx).steps, log: followup.history(repeat.customer) };
    },
    // failure cases
    async failures() {
      const unknown = await new IntakeAgent(mem).handle({ customer: 'Unknown Caller (synthetic)', issue_text: UNKNOWN_ISSUE });
      const other = tickets.find((t) => t.type === 'first-time' && t.group_id !== groupId);
      const m2 = new LocalMemory(); const pid = m2.propose(fixFrom(other), 'followup');
      const unapproved = { issue: other.issue, directSave: await msg(() => m2.save(fixFrom(other))), anonymousApprove: await msg(() => m2.approve(pid, '')), visibleToOthers: (await m2.search(other.issue)).length };
      const bad = new UntracedMemory(); const raw = await bad._find(UNKNOWN_ISSUE);
      const noTrace = { raw_hits: raw.length, usable: (await bad.search(UNKNOWN_ISSUE)).length, questions: (await new IntakeAgent(bad).handle({ customer: 'x', issue_text: UNKNOWN_ISSUE })).questions_asked, dispatchRefusal: await msg(() => dispatch.plan({ prior: raw[0], trace: null })) };
      return { unknown: { matches: unknown.prior ? 1 : 0, issue: UNKNOWN_ISSUE, questions: unknown.questions_asked }, unapproved, noTrace };
    },
  };
}

export async function runStory(tickets) {
  const s = createStory(tickets);
  const arrive = await s.arrive(), proposal = s.propose(), refused = await s.tryUnapproved(), approved = await s.approve();
  return { arrive, proposal, refused, approved, returns: await s.returns(), failures: await s.failures(), measured: await measure(tickets), ids: { first: s.first.id, repeat: s.repeat.id } };
}
