// One memory interface, two implementations (LocalMemory, MekoMemory).
// Interface (all async):
//   search(issueText)        -> hits[]   each hit carries a complete trace or is dropped
//   propose(fix, agentId)    -> proposalId   (pending; NOT searchable, NOT shared)
//   approve(proposalId, who) -> memoryId     (the ONLY way into shared memory)
//   save()                   -> always throws (no direct write path)
// A fix is { group_id, source_ticket, issue, fix, prior_attempts[], history[{id,date}] }.

const STOP = new Set('a an the and or of to in on at is are was were when with after again keeps for it its this that by'.split(' '));
const tokens = (s) => new Set((s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !STOP.has(w)));
export function similarity(a, b) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let both = 0; for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both); // Jaccard
}
export const MATCH_THRESHOLD = 0.5;

export class ApprovalError extends Error {}

export const TRACE_FIELDS = ['memory_id', 'group_id', 'source_ticket', 'approved_by'];
export const hasTrace = (hit) => !!hit && TRACE_FIELDS.every((f) => typeof hit[f] === 'string' && hit[f].trim() !== '');
export const traceOf = (hit) => Object.fromEntries(TRACE_FIELDS.map((f) => [f, hit[f]]));

export class GatedMemory {
  #pending = new Map();
  #n = 0;
  propose(fix, agentId) {
    for (const f of ['group_id', 'source_ticket', 'issue', 'fix']) if (!fix?.[f]) throw new Error(`fix missing ${f}`);
    if (!agentId) throw new Error('propose needs the learning agent id');
    const id = `P-${++this.#n}`;
    this.#pending.set(id, { prior_attempts: [], history: [], ...fix, learned_by: agentId });
    return id;
  }
  async approve(proposalId, approver) {
    if (typeof approver !== 'string' || !approver.trim()) throw new ApprovalError('approve needs a named human approver');
    const rec = this.#pending.get(proposalId);
    if (!rec) throw new ApprovalError(`unknown proposal ${proposalId}`);
    const memoryId = await this._store({ ...rec, approved_by: approver.trim() });
    this.#pending.delete(proposalId);
    return memoryId;
  }
  save() { throw new ApprovalError('direct save refused: propose() then a human approve()'); }
  async search(issueText) { return (await this._find(issueText)).filter(hasTrace); } // no trace, no reuse
  pendingCount() { return this.#pending.size; }
}

export class LocalMemory extends GatedMemory {
  #rows = [];
  async _store(rec) { const memory_id = `L-${this.#rows.length + 1}`; this.#rows.push({ ...rec, memory_id }); return memory_id; }
  async _find(q) {
    return this.#rows.map((r) => ({ ...r, score: similarity(q, r.issue) })).filter((r) => r.score >= MATCH_THRESHOLD).sort((a, b) => b.score - a.score);
  }
}

// ---- Meko adapter -------------------------------------------------------
// Node cannot call MCP tools itself, so the adapter takes an injected transport:
//   transport(toolName, args) -> parsed JSON object returned by that Meko MCP tool.
// Mapping (the only Meko calls it ever makes):
//   search()  -> context_search { query, conversation_id, agent_id, datapack_id }   read results.memory[]
//   approve() -> memory_add     { text, conversation_id, agent_id, datapack_id }    ONLY after approve() passed the gate
//   propose() -> no Meko call (pending is local until a human approves)
// ids come from the caller (config/env); no keys or tokens exist in this code.
export const MEKO_TOOL_MAP = { search: 'context_search', approve: 'memory_add', propose: null };

export function formatFixText(r) {
  const tried = r.prior_attempts?.length ? ` Prior attempts: ${r.prior_attempts.join(' | ')}.` : '';
  const hist = r.history?.length ? ` History: ${r.history.map((h) => `${h.id} (${h.date})`).join(', ')}.` : '';
  return `Synthetic repeated issue ${r.group_id}: ${r.issue}. Fix: ${r.fix.replace(/\.$/, '')}. First-time ticket ${r.source_ticket}.${tried}${hist} Human-approved by ${r.approved_by}.`;
}

// Parses both this module's format and the Session 1 memory text (see docs/meko-proof.md).
export function parseFixText(text) {
  const group_id = /repeated issue (G-[A-Z0-9-]+)/i.exec(text)?.[1];
  const source_ticket = /first-time ticket (T-\d+)/i.exec(text)?.[1];
  const approved = /human-approved(?: by ([^.]+))?/i.exec(text);
  const issue = /repeated issue G-[A-Z0-9-]+(?: \([^)]*\))?: (.+?)\.(?:\s|$)/i.exec(text)?.[1];
  const fix = /Fix: (.+?)(?:\.\s+[A-Z]|\.?$)/.exec(text)?.[1];
  if (!group_id || !source_ticket || !approved || !issue || !fix) return null;
  const tried = /Prior attempts: (.+?)\.\s+(?:History|Human|Synthetic)/.exec(text)?.[1];
  const history = [...text.matchAll(/(T-\d+) \((\d{4}-\d{2}-\d{2})\)/g)].map((m) => ({ id: m[1], date: m[2] }));
  return { group_id, source_ticket, approved_by: approved[1]?.trim() || 'human-approved', issue, fix, prior_attempts: tried ? tried.split(' | ') : [], history };
}

export class MekoMemory extends GatedMemory {
  constructor(transport, ids) { super(); this.t = transport; this.ids = ids; } // ids: { conversation_id, agent_id, datapack_id }
  async _store(rec) {
    const out = await this.t(MEKO_TOOL_MAP.approve, { text: formatFixText(rec), ...this.ids });
    const id = out?.results?.[0]?.id;
    if (!id) throw new Error('memory_add returned no id');
    return id;
  }
  async _find(q) {
    const out = await this.t(MEKO_TOOL_MAP.search, { query: q, ...this.ids });
    return (out?.results?.memory ?? []).flatMap((m) => {
      const p = parseFixText(m.memory ?? '');
      return p ? [{ ...p, memory_id: m.id, learned_by: m.agent_id ?? 'unknown', score: m.raw_similarity_score ?? 0 }] : [];
    });
  }
}
