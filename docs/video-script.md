# Video script (target 4:00, hard limit 5:00)

Spoken text is 409 words (about 2:45 at 150 words per minute); the rest of the 4:25 is clicking and pauses. The hook and the 5-and-2 number land by 0:15 (30 words, about 12 seconds). Every number below is what `npm run demo` and the page print. Re-check them against a fresh run before recording. Speaking pace assumed: about 150 words per minute.

**Before recording:** run `npm run demo:web`, open http://127.0.0.1:4173/ in a fresh window at about 1280 wide, and have a terminal ready in the project folder. Keep the browser window in front while recording: cards fade in and the metric bars fill slowly, and a background window pauses them. Do not show any `.env` file, key or dashboard.

**Page layout to know:** each story step is a white card with a numbered circle on a thin green line down the left. The current step's circle is filled. Amber appears only at the human approval step; green means found or saved; muted red means refused.

Format: **SAY** is word for word. **ON SCREEN** is exactly what the viewer sees.

---

## 0:00 to 0:15 — Hook and number
**ON SCREEN:** the demo page hero. The large headline, then two number blocks: a white block "5 / questions the first time." joined by a green arrow to a pale green block "2 / on the repeat." Hold still, no scrolling.

**SAY:** "A repeat customer never explains the same problem twice. Five questions the first time. Two on the repeat. That is measured, not promised, and I will show you exactly how."

## 0:15 to 0:40 — What it is
**ON SCREEN:** same hero. The grey note under the number blocks: "Measured by code across 8 repeated-issue groups in 30 synthetic tickets, with rule-based agents. Not real customers." On "Three agents share one memory", move the pointer along the row under the button: Intake, Shared memory (the filled green dot), Dispatch, Follow-up, all on one green line. Scroll a little if the row sits below the fold.

**SAY:** "This is Never Ask Twice, built for ContextCon. Three agents share one memory: intake, dispatch and follow-up. Meko is the memory layer. Everything you will see uses synthetic tickets, runs offline, and needs no API key."

## 0:40 to 1:10 — First ticket
**ON SCREEN:** click **Watch it happen**. Card 1 rises in, with its numbered circle filled: the ticket receipt card for T-1009, "Breaker trips every morning." Click **Intake agent: search memory first**. A receipt card appears with a muted red line ending "0 matches" and the list of five questions.

**SAY:** "A customer reports a kitchen breaker that keeps tripping. The intake agent searches memory before it asks anything. Zero matches, so it has to ask all five questions."

## 1:10 to 1:50 — Approval gate
**ON SCREEN:** click **The job gets fixed. Next**. Card 2 is the only amber card: amber border, amber numbered circle, the proposed fix as a receipt (fix, group, source ticket), the amber "Pending: not in shared memory" badge and the amber **Approve as a human** button. Click **Try to save without approval**: two muted red refusal lines and "Other agents can find this fix right now: 0 matches." Then click **Approve as a human**: the card border and badge turn green, "Saved to shared memory", with the memory id and "Approved by" below. Hold a beat on the amber-to-green change.

**SAY:** "The job gets fixed, and the dispatch agent proposes that fix for memory. Watch this. I try to save it without approval, and it is refused. Nothing is remembered until a human decides, and other agents cannot even see it. Now I approve it as a human. Only now is it saved."

## 1:50 to 2:30 — Repeat, different agent, trace
**ON SCREEN:** click **Time passes. Same issue returns. Next**. Card 3, ticket receipt T-1010, "Trips again after new air fryer." Click **Follow-up agent: search memory first**. The green line "The follow-up agent searched memory first, and found the fix the dispatch agent saved." Scroll slowly through the decision trace, a two-column list: Group, Source ticket T-1009, Approved by, Marker human-approved, Memory id, Learned by dispatch, Read by follow-up. Then the two lists: "Already known, not asked (3)" and "Still asks (2)".

**SAY:** "Weeks later the same breaker trips again, and this time a different agent picks it up: follow-up. It searches memory first and finds the fix the dispatch agent saved. Here is the decision trace: the group, the source ticket, who approved it, and the memory id. No trace, no reuse. It already knows three things, so it asks only two: when it started, and what equipment is involved."

## 2:30 to 3:05 — Real Meko proof
**ON SCREEN:** switch to `docs/meko-proof.md` in an editor or the repo page. Scroll from "Search BEFORE" (empty result, match quality low) to "Search AFTER" (high, similarity 0.828), then to "Meko Proof 2".

**SAY:** "I also proved this loop in real Meko, using its tools. Before approval, searching for this issue returned nothing. After the human approved the save, the same search returned the fix. Then, acting as the follow-up agent, I searched with only the customer's one line, and it retrieved the approved fix without asking them to repeat anything. The demo page itself uses a local store, so it runs anywhere."

## 3:05 to 3:35 — Metrics
**ON SCREEN:** back to the page. Click **Show the numbers. Next**. Card 4: two large comparisons, "40 → 16" questions and "40 → 24" steps, with the repeat number in green and "24 fewer (60%)" and "16 fewer (40%)" underneath. Let the bars fill (about two seconds): dark for first time, green for repeat. Then the per-group table, 5 → 2 and 5 → 3 in every row. Pause on the grey note about synthetic tickets and rule-based agents.

**SAY:** "Across all eight repeated-issue groups, questions go from forty to sixteen, and steps from forty to twenty-four. That is sixty percent and forty percent fewer. These are synthetic tickets and rule-based agents, so this measures what the agents ask on this data, not real customers or time saved."

## 3:35 to 4:00 — Failure cases
**ON SCREEN:** click **What if it goes wrong? Next**, then **Run the three failure cases**. Card 5 shows three quiet cards, one per case, each with a bold heading: "Unknown issue", "Unapproved fix", "Memory hit with no trace". No red here.

**SAY:** "And when memory has nothing safe to offer, it says so. An unknown issue gets all five questions, with no guessing. An unapproved fix is refused. A memory hit with no approval marker is not reused."

## 4:00 to 4:25 — Prove it and close
**ON SCREEN:** the "Check it yourself" card under the failure cases, with `npm run prove`, then cut to the terminal. Type `npm run prove` and let the PASS lines scroll to the final "MEASURED" line. End on the hero or the repo page.

**SAY:** "One command checks all of it, with no key and no network: npm run prove. The code is open source. A repeat customer should never explain the same problem twice, and if one agent fixed it yesterday, every agent knows it today."

---

## Do not say
- Do not say the demo page calls Meko. It uses the local store. Meko was proven separately, through its tools, as shown in the proof doc.
- Do not call the numbers real-customer results, savings or time saved.
- Do not call the approval anything but simulated on the page, if asked.
