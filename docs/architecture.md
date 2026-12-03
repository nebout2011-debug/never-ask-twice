# Architecture

```
tickets.json ──► prove.mjs (data checks)
                      │
 customer ──► IntakeAgent ──search first──► Memory ◄──approve(human)── propose ◄── FollowUpAgent
                 │ ctx + trace                 ▲ one interface, two stores
                 ▼                             │ LocalMemory (default) | MekoMemory
            DispatchAgent ──► plan             │
                                               └─ hit without trace is dropped (no trace, no reuse)
```

## Memory interface (`src/memory.mjs`, all async)
| call | behaviour |
|---|---|
| `search(issueText)` | returns hits; each has `memory_id, group_id, source_ticket, approved_by` or is dropped |
| `propose(fix, agentId)` | pending only: not searchable, not shared, no Meko call |
| `approve(proposalId, human)` | the only path into shared memory; needs a named approver |
| `save()` | always throws `ApprovalError` |

## Meko mapping (`MekoMemory`)
| interface call | Meko MCP tool | notes |
|---|---|---|
| `search` | `context_search` (`query, conversation_id, agent_id, datapack_id`) | reads `results.memory[]`; entries that do not parse into a traced fix are discarded |
| `propose` | none | pending stays local |
| `approve` | `memory_add` (`text, conversation_id, agent_id, datapack_id`) | called only after the gate passes; text carries group, ticket, fix, `Human-approved by <name>` |

Node cannot call MCP itself, so `MekoMemory` takes an injected `transport(tool, args)` that returns the tool's parsed JSON. Ids are passed in by the caller. No keys, tokens or secrets exist in code or files. Tested with a fake transport and with the exact Session 1 memory text; not yet run live from Node.

## Agents (`src/agents.mjs`)
- **Intake:** `search` before any question. A question is skipped only if the retrieved record holds the matching field (`issue`, `prior_attempts`, `history`). `when_started` and `equipment_details` are never in memory, so repeats still ask them.
- **Dispatch:** with a traced prior fix: `apply_prior_fix, verify_fix, escalate_root_cause_review` (3 steps). Without: `diagnose_onsite, identify_root_cause, apply_fix, verify_fix, submit_fix_for_approval` (5 steps).
- **Follow-up:** logs tried / worked / promised; `learn()` only proposes.

## Metrics (`src/metrics.mjs`, `npm run demo`)
Per group: first-time handling (empty memory), a different agent learns and a simulated human approves, then repeat handling. Questions and steps are counted from what the agents return. Last measured: questions 40 → 16, steps 40 → 24 over 8 groups.

## Visual demo (`web/`, `scripts/serve.mjs`, `src/story.mjs`)
- `src/story.mjs` holds the guided story as plain steps (`arrive`, `propose`, `tryUnapproved`, `approve`, `returns`, `failures`). The page calls them on clicks; `prove` and tests call `runStory()` to run the same sequence headlessly.
- The page imports `src/` modules directly (browser-safe, no node imports) and fetches `data/tickets.json`. Nothing is duplicated and nothing leaves the machine.
- The story has two different agents on purpose: the dispatch agent proposes the fix, the follow-up agent reuses it.
- Hook numbers are bound from `measure()` (`data-bind`), and `prove` fails if digits are typed into the hook markup.
- The server serves only `web/`, `src/` and `data/tickets.json`, checked on the resolved path (encoded `..%2f` traversal returns 404), on 127.0.0.1.
