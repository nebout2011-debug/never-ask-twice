# Meko Proof (Session 1)

Synthetic data only. Datapack: `meko_default_datapack` (`26ae07c1-9bb2-4bb2-9d80-79a0a815220d`), confirmed with `datapack_list`. Agent id: `claude_code`. No keys, tokens or secrets are recorded here.

Query used for both searches (via `context_search`):
> Kitchen circuit breaker trips when microwave and toaster run together (synthetic repeated issue G-ELEC-BREAKER)

## 1. Search BEFORE (2026-12-02, before any save)
- knowledge_base: `[]`, memory: `[]`, conversation hits: `[]`
- `match_quality`: **low**
- Meko hint: "Weak or no match: do not guess; tell the user this datapack does not cover it."

## 2. Approved fix (human approval given in-session, then saved with `memory_add`)
> **Synthetic repeated issue G-ELEC-BREAKER (electrical):** Kitchen circuit breaker trips when the microwave and toaster run together (also after a new air fryer was added). Root cause: a shared 15A kitchen circuit is overloaded. Fix: add a dedicated 20A appliance circuit and label the panel. Resetting the breaker does not hold, so if a customer reports this again, check for the dedicated 20A circuit first. History for the synthetic customer "Tessaly Brandt Residence": first-time ticket T-1009 (2026-02-03), repeats T-1010 (2026-04-11) and T-1011 (2026-06-27). Synthetic demo data, human-approved.

`memory_add` result: event `ADD`, memory id `46a7eb04-7942-4421-aa88-3e885afb49e0`.

## 3. Search AFTER (same query)
- memory: 1 result, id `46a7eb04-7942-4421-aa88-3e885afb49e0` (the approved text above, verbatim), created 2026-12-02T15:34:10Z, agent_id `claude_code`
- `raw_similarity_score`: 0.828, `score`: 0.417
- `match_quality`: **high**
- Meko hint: "Strong match: use these results to answer."
- Tokens: Meko reported 9800 saved of 10000 (its own estimate, not independently verified).

## What this shows / does not show
- Shows: before the approved save the datapack returned nothing; after it, the same query returned the fix as a high-quality match.
- Does not show: multiple agents sharing it, retrieval of anything beyond this one memory, or any measured first-vs-repeat resolution improvement. Those are later sessions.

---

# Meko Proof 2 (Session 2): follow-up agent retrieves the Session 1 fix, customer repeats nothing

Nothing new was saved to Meko in this session: no `memory_add` was called by me. Same datapack and agent id as above.

## Trace (2026-12-02), `context_search`
Query, written as the follow-up agent would receive a returning customer's one-line message, with no history, no cause and no previous fix supplied:
> Tessaly Brandt Residence says the kitchen breaker is tripping again with the microwave and toaster

Result:
- `match_quality`: **mid** (Meko hint: "Partial match: use these results, and tell the user what is missing.")
- Top memory: id `46a7eb04-7942-4421-aa88-3e885afb49e0`, `raw_similarity_score` **0.718**, agent_id `claude_code`, created 2026-12-02T15:34:10Z. It is the Session 1 approved text, verbatim:
  > Synthetic repeated issue G-ELEC-BREAKER (electrical): ... Fix: add a dedicated 20A appliance circuit and label the panel. ... first-time ticket T-1009 (2026-02-03), repeats T-1010 (2026-04-11) and T-1011 (2026-06-27). Synthetic demo data, human-approved.
- Decision trace the agent can show: group `G-ELEC-BREAKER`, source ticket `T-1009`, approved-by marker `human-approved`, memory id above.
- The customer was asked nothing. Prior fix, cause and visit history all came from memory.

## Caveats (measured, not hidden)
- Eight further memories came back with scores 0.12-0.20. They are notes about this project (deadline, rules, file requirements) that the session hooks auto-extracted into the datapack from the build conversation. They are unrelated to any ticket, they are not fixes, and they carry no group id, ticket or approval marker. `MekoMemory` drops anything it cannot parse into a traced fix, so none of them could be reused. It means this shared default datapack holds non-support content, and a dedicated datapack would be cleaner.
- `match_quality` was "mid", not "high" as in Session 1, because the query was phrased as a customer would and the datapack now has more content to compare.
- This proof ran through the Claude Code MCP tools. `MekoMemory` (tested with a fake transport and with this memory's exact text) has not been run live against Meko from Node.
