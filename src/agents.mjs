// Three agents, three roles, one shared memory interface (src/memory.mjs).
import { hasTrace, traceOf } from './memory.mjs';

// Each question can be answered from a prior fix only if that record has the field. Data-driven, not hardcoded per group.
export const QUESTIONS = {
  describe_symptom: 'issue',
  when_started: null,        // always new information
  what_tried_before: 'prior_attempts',
  equipment_details: null,   // not in the ticket data, so memory can never answer it
  previous_visits: 'history',
};
const filled = (v) => (Array.isArray(v) ? v.length > 0 : !!v);

// Shared by Intake and Follow-up: search BEFORE asking anything, ask only what memory could not answer.
async function triage(memory, { customer, issue_text }) {
  const prior = (await memory.search(issue_text))[0] ?? null;
  const from_memory = [], questions_asked = [];
  for (const [q, field] of Object.entries(QUESTIONS)) (prior && field && filled(prior[field]) ? from_memory : questions_asked).push(q);
  return { customer, issue_text, prior, trace: prior ? traceOf(prior) : null, from_memory, questions_asked };
}

export class IntakeAgent {
  name = 'intake';
  constructor(memory) { this.memory = memory; }
  handle(report) { return triage(this.memory, report); }
}

export class DispatchAgent {
  name = 'dispatch';
  constructor(memory) { this.memory = memory; } // optional: only needed for learn()
  learn(fix) { return this.memory.propose(fix, this.name); } // proposes only; cannot store
  plan(ctx) {
    if (ctx.prior) {
      if (!hasTrace(ctx.prior)) throw new Error('refusing to reuse a fix without a trace');
      // P-01: repeats go to a senior technician for root-cause review
      return { next_step: 'apply_prior_fix', steps: ['apply_prior_fix', 'verify_fix', 'escalate_root_cause_review'], reused_fix: ctx.prior.fix, trace: ctx.trace };
    }
    return { next_step: 'diagnose_onsite', steps: ['diagnose_onsite', 'identify_root_cause', 'apply_fix', 'verify_fix', 'submit_fix_for_approval'], reused_fix: null, trace: null };
  }
}

export class FollowUpAgent {
  name = 'followup';
  #log = [];
  constructor(memory) { this.memory = memory; }
  record({ customer, group_id, tried, worked, promised = [] }) { this.#log.push({ customer, group_id, tried, worked, promised }); }
  handleReturn(report) { return triage(this.memory, report); } // a returning customer reaches follow-up
  history(customer) { return this.#log.filter((e) => e.customer === customer); }
  // Learns a fix and PROPOSES it; it cannot store it.
  learn(fix) { return this.memory.propose(fix, this.name); }
}
