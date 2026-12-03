# Never Ask Twice

**A repeat customer never explains the same problem twice.**
5 questions the first time. 2 on the repeat.

ContextCon: Remember Everything, Challenge 2 (Agentic support, "Never Solve It Twice"). If one agent fixed it yesterday, every agent knows it today.

Those two numbers are measured by code (see [Measured results](#measured-results)), on synthetic tickets with rule-based agents. They are not a claim about real customers.

## What it is

Three small agents share one memory interface:

- **Intake** searches memory before it asks anything, then asks only what memory could not answer.
- **Dispatch** picks the next step from the same context (apply the prior fix, verify, escalate; or diagnose from scratch) and proposes new fixes.
- **Follow-up** records what was tried, what worked and what was promised, and handles returning customers the same way intake does.

Rules enforced in code and tests:

- **Human approval gate.** A fix reaches shared memory only through `propose()` and then a named human `approve()`. Direct saves and anonymous approvals are refused, and a pending fix is invisible to every agent.
- **Decision trace.** Every reused fix carries `memory_id`, `group_id`, `source_ticket` and `approved_by`. No trace, no reuse.
- **Cross-agent reuse.** The agent that learns a fix is never the one that reuses it in the demo (dispatch proposes, follow-up reuses).

## How Meko is used

Meko is the shared memory layer. The mapping, in `src/memory.mjs` and `docs/architecture.md`:

| step | Meko MCP tool |
|---|---|
| search before asking anything | `context_search` |
| save a fix, only after a human approves | `memory_add` |
| a different agent retrieves it, with the trace | `context_search` |

What has been shown against real Meko, using the MCP tools from Claude Code (full traces in [`docs/meko-proof.md`](docs/meko-proof.md)):

1. A search for a synthetic repeated issue returned nothing (`match_quality: low`).
2. After the founder approved the exact text, `memory_add` saved it and the same search returned it (`match_quality: high`).
3. Acting as the follow-up agent, a search using only a returning customer's one-line message retrieved the approved fix, with no re-explanation.

What has not: the `MekoMemory` adapter has never run live from Node (it takes an injected transport and is tested with a fake one and with the real saved text). The demo, `npm run demo` and `npm run prove` use the local in-memory store, so they run anywhere with no key and no network.

## Run it (no API key, no network, zero dependencies)

Requires Node 20 or newer.

```
npm run prove     # validates the data and every claim below; prints PASS/FAIL
npm test          # unit tests
npm run demo      # prints the measured first-time vs repeat table
npm run demo:web  # visual demo at http://127.0.0.1:4173/  (PORT=xxxx to change)
```

The web demo is a static page served by a tiny local server (127.0.0.1 only, serves only `web/`, `src/` and `data/tickets.json`). It runs the same `src/` agents in the browser. Every number on it is computed at load.

## Measured results

Source: `npm run demo`. 30 synthetic tickets, 8 repeated-issue groups, each handled once as a first-time issue and once as a repeat, by the three agents sharing one local memory.

| | first-time | repeat |
|---|---|---|
| questions asked | 40 | 16 |
| steps taken | 40 | 24 |

That is 24 fewer questions (60%) and 16 fewer steps (40%). Per group it is 5 questions down to 2, and 5 steps down to 3, in every group. `npm run prove` fails if these README numbers stop matching the measured ones.

Labelled plainly: synthetic tickets, rule-based agents (no LLM), local memory, simulated approval.

## Honest limits

- **Synthetic and rule-based.** The 30 tickets are invented, and the agents follow fixed rules. The counts measure what the agents ask and do on this data. They do not measure real customers, resolution time, satisfaction, latency or cost.
- **Identical results per group.** 5 to 2 and 5 to 3 are the same everywhere because the rules are deterministic. They are not an effect size. The 2 remaining questions (`when_started`, `equipment_details`) are ones this data can never answer from memory.
- **The approval is simulated in the demo.** The "human" is whoever clicks Approve. The gate itself is enforced and tested.
- **Repeats still escalate.** A repeat means the last fix did not hold, so the repeat path ends with a root-cause review (policy P-01). The data records the same resolution text on every visit, so it does not show a repeat fixed differently.
- **Local matching is simple.** The local store matches by word overlap, not semantic search. Real semantic retrieval is Meko's.
- **Meko proof scope.** One fix was saved and retrieved, in a shared default datapack that also contains auto-captured notes about this project. The parser ignores anything that is not a traced fix.
- **Tested in one browser.** The page was checked in one Chrome at desktop width and an emulated 375px phone, by keyboard and with reduced motion. Not on real devices, other browsers or a screen reader.

## Synthetic data only

Every customer, ticket and history is invented. No real caller or client data is used anywhere, and `npm run prove` scans the data for phone, email and street-address patterns.

## Layout

```
data/       synthetic tickets and policies
src/        memory (local + Meko adapter), agents, metrics, guided story
scripts/    prove, demo, local web server
web/        the visual demo page
test/       node:test suites
docs/       architecture, Meko proof traces, video script
```

## License

MIT, see [LICENSE](LICENSE).
