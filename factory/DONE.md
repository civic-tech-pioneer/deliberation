# Done

### S615: the judge's role wait is pinned by tests and told truly
Upkeep (deliberation: one upkeep in flight, the S614 provider fix counted outside). Sketched 2026-12-21 by Deputy Paper, no separate spec-check: tests and the wording of map TECHNICAL 4 only. Builder Codex, reviewer Claude. No adversary (no boundary changes; tests only).
Issues: #226 (P1.1, P1.2 of S614 r1), #227 (P1.3, P1.4, AR1.1, AR1.2, P1.6).

Outcomes:
1. A unit test pins the three-attempt cap for judge failures other than `role_disabled` (fails if the condition is made `true`) (#226 P1.1).
2. The kept C4 test shows `judge-edge` alone lets no impression on a root claim, then `judge-claim` does; a comment says the 20 s assertion also covers "enabled in another space" (#226 P1.2).
3. Map TECHNICAL 4 says what is true: proposer and judge rows capped in an older store stay capped; the role wait ends after the durable loop's step limit (about 16.7 h); AR1.1 and AR1.2 recorded as accepted limits beside the proposer rule (#227).
4. `api.round-progress` words a judge waiting for its role as waiting, not failed (#227 P1.6), with a test.

Touches: deliberation `logic/` (runner tests, round-progress wording), `scripts/c4_contracts.py`, `design/map/TECHNICAL.md`, `ui-src/` only if the page shows that wording. Interfaces: none changed.
Done 2026-12-21: merged 49a13ac8 (PR #229), r1 1/5, r2 0/3 approve; user-sim ACCEPTED; no adversary (no boundary). Closes #226, #227. Polish #230 (C4 worklist), #231.


### S614: a judge waits for its role instead of giving up
Upkeep (provider bug, outside the upkeep count: it blocks triage S613, main line). Sketched 2026-12-21 by Deputy Paper, no separate spec-check: one rule in map TECHNICAL 4 (judge attempts) changes, to match the proposer rule beside it. Builder Codex, reviewer Claude. The adversary runs (grants: `judge-claim`/`judge-edge` per space).
Why: triage S613 (triage#174) opens questions with Jev as judge before the owner enables the judge roles. Each refused judge step (`impression_store:role_disabled`) consumes one of three attempts, so a node is capped for good and enabling the roles later never brings the judge back; the creator's `govern` and `resume` do not re-arm it (runner.rs `MAX_ATTEMPTS`, jobs.rs `apply_govern`). Map TECHNICAL 4 already exempts `role_disabled` for proposer steps.

Outcomes:
1. A judge step refused with `role_disabled` consumes no attempt; it is tried again on the same schedule as a proposer step with its role off, so enabling `judge-claim`/`judge-edge` later lets the same question's judge state its impressions without any call by the person or the creator. Other judge failures stay capped at three.
2. A refused judge step spends no exploration round: the question's round budget is not used up while the judge waits for its role.
3. With the roles never enabled, the judge says nothing on that question (F-AGT/grant checks unchanged; adversary attacks a role enabled in another space and `judge-claim` alone).
4. Map TECHNICAL 4 states the judge rule beside the proposer rule; "A node capped after repeated judge failures is not re-asked" applies to failures other than `role_disabled`.
5. A kept served or contract test: open with Jev as judge and the roles off, wait past three attempts, enable both roles, and the root gets an impression; plus the never-enabled case.

Touches: deliberation `logic/` (runner, jobs), `design/map/TECHNICAL.md`, `tests/`. Interfaces: none changed.
Constraints: the async-first hold stands: no new polling for an answer; reuse the proposer's existing role-wait schedule, no new timer kind. No real Jev in any cloud test.
Done 2026-12-21: merged dacc4f3d (PR #225), r1 approve 0/6; adversary HELD, user-sim ACCEPTED. Accepted AR1.1 (role wait ends after ~16.7 h, durable 1000 steps) and AR1.2 (C8 may be charged again after its retention); polish #226, #227. Unblocks triage S613.


### S269: one person, one question: the live argument map with a judge and cruxes (Initiative part: collective-stack / P6: done)

Sketched 2026-12-02 ~01:35 UTC by Deputy Rock. Builder codex (rule 3: S266, S267 Codex, S268 Claude), reviewer claude. First slice of this repository. spec-check not run: the design documents are 17 hours old (2ca9e87, the independence rewrite the decompose review checked); TECHNICAL 7's open questions belong to steps 2, 3 and 5, none to this one.
Ledger: https://github.com/civic-tech-pioneer/watane-mods/blob/main/initiatives/collective-stack.md (c68eed6). Part P6, verbatim:
| ST6, ST4 | deliberation | P6: step 1 plus cruxes (VoI top three, sway) in the worklist: open on a subject (idempotent), claims, edges as claims, stances, one proposer, Jev's impressions as agent-voice attitudes "judge (Jev) for Alice", DF-QuAD, three lenses, the answer as an aggregate (per mille), the live-map page (list, inspect, govern, raise and stance) with its seed and cassette. Jev is asked through the judge capability (C8) under a grant the person sees at install and can withdraw; deliberation holds no key, no account and no origin for Jev, and shows "judge not available" when the call is refused. Its own durable timers drive one proposer round, impressions, cruxes, and polling the judge. Cloud teams and previews use the C8 fake or the Jev mod on the scripted judge (host 19.9). Best-first exploration, budget, stop rule stay in step 2 (scope change 2026-12-01: was a judge account of its own). | owns "argument maps on any subject: claims, edges that are claims, stances; credence, value of information, cruxes" | P1, P13 (or the C8 fake) | need: build and demo ST6 before P13 publishes; tests: agentic-harness's C8 contract tests, which the fake and P13 both pass; ST6 is done only on the real Jev mod | agreed; ready once P1 is done and the C8 fake with its contract tests is on agentic-harness main | |
Demands this part makes, verbatim:
| D8 | P6 deliberation | attitudes | ST4: subject types and kinds open to any capability (deliberation.* declared by deliberation), an edge as a subject naming its two ends | C1 |
| D9 | P2, P3, P6 | agentic-harness | ST1, ST2, ST4: a tool-less session a mod starts for a role under a profile the participant enabled; a stable role and profile name for the voice label | C5 |
| D10 | P6 deliberation | system-one | ST6, ST4 (changed 2026-12-01): ask Jev for a judgment and get the verdict back without holding Jev's key or any account, also while the page is closed; the authority shown at install and withdrawable | C8 |
| D12 | P13 system-one | watane | ST6: Jev's key kept by the host for one origin, the Jev mod never holding it, and its key section on the System One mod's manager page | C7 |
| D12 | P2, P3, P6 | agentic-harness | ST1, ST2, ST6: a mod with the same `sessions` interface whose answers a test scripts, for end-to-end tests and previews | C5 |
Contracts it is party to, verbatim:
| C1 | attitudes | rating, ranking, deliberation, triage | `attitudes.wit` (attitudes TECHNICAL 7): `subject(space, type, title, body, refs) -> id`, `get(id)`; `state(space, subject, kind, value, basis, prov, voice)`, `draft(...)` (also with `basis`: opinion or assessment, attitudes F-ATT-5), `retract(space, subject, kind, voice)`; `current(space, kinds, subjects?) -> list<attitude>`; `drafts(space)`; `confirm(drafts)` shown in the attitudes page, never by the caller; `claim(space, worklist, item, ttl)`, `claims(space)`; event `changed` with no space and no kind (a subscriber re-reads through checked calls). F-SAF-1 (attitudes D001, 2026-12-01): a `declare` call bound to the host caller identity names the kinds a capability reads and writes; the participant approves per space on the attitudes page; access = declared ∩ approved; a kind is owned by the full identity that declared it for writing; attitudes stamps caller and space into origin and prov; a grant covers the immediate caller only. Plus the attitudes-agg Aggregate contract (TECHNICAL 4: pure, deterministic, versioned, lenses as parameters, worklists as aggregates), which travels as source: each capability mod carries a verbatim copy of the crate's source under `logic/src/attitudes_agg/`, headed with the attitudes commit it came from, and its CI fails when the copy differs from that commit (a check attitudes ships); the crate uses only watane-dev's allowlisted crates and the UI kit (TECHNICAL 6). Recorded cassettes replay only into demo spaces, provenance "recorded". | owned by attitudes: a conformance suite for attitudes.wit and an oracle test of any engine against the recompute engine on seeded random logs; consumers run it | agreed |
| C4 | deliberation | triage | `deliberation.wit` (deliberation TECHNICAL 5): `open(space, subject, question?, positions) -> question-id`, idempotent; `answer(space, question, lens, semantics?) -> list<root-credence>` (per mille); `cruxes(space, question, lens) -> list<crux>` with VoI and sway; `raise-claim`, `raise-edge`, `stance` in the caller's own agent voice or as the participant's drafts, with `prov` naming the caller; event `changed(space, question)`. The full interface is deliberation TECHNICAL 5. | owned by deliberation: DF-QuAD golden maps; idempotent open | agreed |
| C5 | agentic-harness | rating, ranking, deliberation | A client imports `mods:agent@0.1.0` `sessions` (harness TECHNICAL 2.3): `profiles()`, `check(profile, overlay)`, `start(key, profile, overlay, input)` idempotent by key, returning a session id at once; `attach(session, after, caps)` or `read(session, after, before, max)`; `delete`. Only the participant gives a client a profile (9.10): a capability may offer its role profile (`offers.profiles`, 2.3); the participant adopts (`store`) and allows it for that client (`allow`, an `agent-access.ask` answered in the app); `start` uses the pinned version; `withdraw` ends its turns. Tool-less: `tools: []` on Claude, no toolsets, skills or delegates on OpenAI (11, 9.5); the overlay only narrows (`system-prompt-append` carries the role's prompt). The answer (9.4): a `message` entry with role `agent`, then a `turn` entry ending `idle` or `idle {failed}`; with the profile's `json-schema` the kernel checks the structured answer. No kernel replay of recorded answers. | owned by agentic-harness: stage F's AGT-J7 (case 86), run against the kernel and the P12 mock; cloud teams test on `watane-dev serve --script` with dev's fake claude, scripted Responses server and fake access answers (watane S172 `094804b8` or later) | agreed |
| C7 | watane | system-one (P13, the System One mod); deliberation (P6, timers only) | Account `judge` (host 19.4, N10): keyed by the calling mod's identity, one origin, POST only, no redirects, the host adds `Authorization`; local and preview mods get `no-account`; the scripted judge for previews (19.9). The app shows the key section to the mod marked as the key holder (P11, S241). Timers are durable and fire into `timer-sink.fired` (19.6); work continues while the app runs with no page open, not while it is quit. (Changed 2026-12-01: the consumer of the account is the Jev mod, not deliberation.) | owned by watane: S63 variant with a non-Claude mod (P11) | changed |
| C8 | system-one (P13) | deliberation (P6); later the checked claude-code provider | The judge capability. `start(claim, basis, optional context) -> request id`, `poll(request id)`, `cancel(request id)`; every call returns within its budget; a retry of `start` with the same request id judges once. The basis is plain text: the claim to judge (one sentence); a short list of items bearing on it, each with a stable id, its text and `for`, `against` or `context`; optionally crux answers already given, as items marked "answered by the asker". The verdict is a record the Jev mod keeps until read: `supports`, `opposes` or `unsettled`; a score in [0, 1] for "how likely the claim is true given only this basis" (0.5: the basis does not settle it; may be absent with `unsettled`); reasons as short texts, each citing the basis item ids it rests on. The Jev mod's own refusals each name their cause (over budget, unknown request id, basis refused, judge unavailable, cancelled); the host's refusal of an ungranted, withdrawn or absent call is watane's, passed through as its own case, never wrapped. A verdict is content: no consumer lets it approve a grant, an install or a consent. Reached only with watane's `Call { interface, provider }` grant (pkg 4.5). | owned by system-one: C8 contract tests and the scripted fake that passes them, before P13; P13 passes them too | agreed |
Story ST6: Bo opens a question on its own; a proposer and a judge build the map, and a crux he answers moves the answer. Demo: deliberation's page, one-click demo, live map, three lenses, cruxes in the worklist; real Jev only as a deputy probe on the Mac. Builds on: P1 (done), P13 (done: system-one #2 the C8 fake and contract tests, #9 the real Jev mod), P12 (done: agentic-harness mock of `sessions`). VISION order of work 1 plus the cruxes of step 2.

Outcomes:
1. Through `deliberation.wit` (C4), a caller opens a deliberation on a subject or a typed question (idempotent per subject), raises claims and edges (an edge is a claim, and can itself be attacked or supported; the same text is the same claim, F-MAP-1, F-MAP-2), gives stances, and reads every node's credence and the answer per mille by DF-QuAD under three lenses (people only, agents only, both; F-CRD-1 to F-CRD-4). The C4 contract tests ship: DF-QuAD golden maps and idempotent open.
2. On deliberation's own durable timers (C7, timers only), one proposer round runs through `mods:agent` `sessions` (C5) under the role profile the participant allowed: its arguments are raised in the proposer's own agent voice, with no stance (F-STN-2, F-EXP-1, F-EXP-2); a failed proposer is skipped and shown, never stops the deliberation (F-EXP-8). Tests use agentic-harness's P12 mock.
3. Each new node gets the judge's impression through the judge capability (C8) under a `Call` grant the person sees at install and can withdraw: stored as an agent-voice attitude labelled "judge (Jev) for <participant>" (F-JDG-2, F-JDG-3), polled on a timer; a refused or failed call shows "judge not available" and the map goes on. Deliberation holds no key, account or origin for Jev. In a preview it passes against system-one's C8 fake and against the real Jev mod on watane's scripted judge (host 19.9); the root shows when a judge and the arguments disagree (F-CRD-6).
4. The worklist names the top three cruxes by value of information, with sway (TECHNICAL 3), read through `cruxes`; a stance given on a crux moves the answer, on the page and through `answer`.
5. The page (calls only `deliberation.wit`, F-APP-5): the list, the open form, governance for the creator, the live map (claims and edges as cards, credence bars animated from the previous value), each node opened to its base, every stance and impression with author and voice, every argument with its weight, settled or not (F-CRD-5); raise and stance from the page. A seeded demo question with a recorded cassette runs in a preview with no agent plan and no judge key (F-PAG-6). Styled from attitudes' shared UI kit, like rating's and ranking's pages. `deputy compares` it with rating's page before merge.

Touches: everything (new repository): `wit/`, `logic/` (with the attitudes-agg copy under `logic/src/attitudes_agg/`, C1), `ui-src/` and `ui/`, `tests/`, `design/TECHNICAL.md` sections 1 to 6 (the signatures once designed; N3 and N4 rewritten to C8 and C7 timers).
Interfaces: `deliberation.wit` (C4) is new and public, costly to undo (Door C): the foreman writes its design to the deputy as a BLOCKED commit before code, as rating and ranking did. Consumes C1 (attitudes), C5 (sessions), C7 (timers), C8 (judge) as they are on their mains.
Constraints: no real Jev key and no real agent plan in CI or the cloud: the C8 fake, the Jev mod on the scripted judge, the P12 mock and the cassette. Best-first exploration, budget and stop rule, the sorter's full catalog, both proposer backends, transcripts, framing and several people stay in later steps (VISION order of work). ST6 is done only on the real Jev mod: a deputy probe on the Mac with the human's key after merge (system-one's Waiting on the human); it blocks nothing. Comparer and judge roles go through attitudes' role pattern, as ruled for S248 and S249. Size: wide; the foreman splits it over parallel implementers, and a plan past 20 tasks comes back as a split proposal.
Digest: Bo opens a question on its own; a proposer and a judge build a live argument map with DF-QuAD answers and cruxes; the map refreshes live. Builder codex, reviewer claude; 3 rounds (r1 7/7, r2 3/5 stalled -> CUT by the deputy to live refresh, the judge edge sentence, a 3-attempt retry cap; r3 0/3 approve); merged 2026-12-02 ~06:10 UTC (PR #4). Known limits in TECHNICAL (R2.1-R2.6, capped node not re-asked). Polish -> issues #5-#13. Initiative part P6 done.

### S277: deliberation upkeep after S269; positions belong to their question
Sketched 2026-12-02 06:12 UTC by Deputy Rock. Upkeep lane (exempt from the size rule). Builder codex (rule 3: S275 codex, S276 claude), reviewer claude. spec-check: the first task changes FUNCTIONAL (D-POS below) with the spec-change skill.
Issues, core first: #9 (positions shared across questions: D-POS), #5 (no gate runs the live C4 contracts; copy checks never run in CI), #10 (one node's judge success clears another node's capped cause); then polish #6, #7, #8, #11, #12, #13 where cheap.
Outcomes: each issue's own check; for #9 on the real programs: two questions in one space, each with Yes/No, show two separate maps and two answers; a claim raised under both still is one node (F-MAP-5 holds for claims). The PR body lists `Fixes #<n>` per issue fixed.
Constraints: no change to C4 records or signatures (`deliberation.wit` as S269 merged it); a position's key changes (positions only), which needs no migration (no space holds real data yet; say so in TECHNICAL).
Touches: deliberation `logic/`, `ui-src/`, `check.sh`, `.github/workflows/` for #5, `design/`. No other deliberation slice is in flight.
Merged 2026-12-02 PR #15. Positions belong to their question; deliberation upkeep after S269 done. Builder codex, reviewer claude; r0 1/0 (F0.ci), r1 0/9 approve (user-sim REJECTED on P1.1 raw node ids, regraded polish by the deputy -> #16). Polish #16-#22; accepted R1.1-R1.3 (#20, #22). Factory: sibling checkouts in factory-ci (watane-mods#22). ~1.5 h in flight.

### S286: deliberation upkeep after S269 and S277 (polish #6-#8, #16-#22)

Sketched 2026-12-02 12:35 UTC by Deputy Rock. Upkeep lane. Builder codex, reviewer claude. Exempt from the size rule (upkeep). spec-check: not rerun (docs-only records into design/TECHNICAL.md and AGENTS.md).
Issues: #22 (record accepted R1.1, R1.2 in TECHNICAL), #21 (c4_contracts.py gaps; position_claim duplicates claim), #20 (claim-id(text) can no longer give a position id), #19 (AGENTS.md/check.sh fast loop needs sibling checkouts; stale comments; as far as it goes without the factory change watane-mods#22), #18 (map tests: edge wording assertion that always passes; readableError untested), #17 (pin the #10 fix directly), #16 ("What needs attention" shows raw node ids), #8 (page texts: Rust debug JudgeError, bare not_granted, edges as support/at), #7 (provenance: timer-tick raises record caller:host; role-result value), #6 (demo tests assert one error only; proposer::recorded).
Outcomes (user-sim, on the real programs with attitudes, system-one and agentic-harness mock from main):
1. The deliberation page never shows a raw node id, a Rust debug error or a bare code: each refusal and issue reads as a sentence (#16, #8).
2. Each other issue is checked by a test that fails without its fix, or by the doc it records; the PR body lists `Fixes #n` per issue closed and says what of #19 waits on watane-mods#22.
Touches: `logic/`, `ui-src/`, `ui/` (rebuilt), `tests/`, `design/`, `AGENTS.md`, `check.sh`. Interfaces: none created or changed.
Constraints: no edits outside deliberation.
Merged 2026-12-02 PR #24 (rebase e4840261). The page names claims and refusals in sentences, no raw node ids or Rust debug errors; upkeep #6-#8, #16-#18, #20-#22 closed, #19 part (waits on watane-mods#22). Builder codex, reviewer claude; r1 5/8, r2 1/6 (stalled by rule on F2.1, ruled a one-line fix, no cut), r3 0/2 approve, user-sim ACCEPTED. Accepted A1.1 (kit shows the subject id). Polish #35-#39. ~2.9 h in flight.

### S288: upkeep: the S286 polish (#35 to #39) and #19: done (PR #41, squash 658b3e74, 2026-12-02 20:55)

Upkeep, polish; one PR, `Fixes #n` per issue in its body. Exempt from the size rule (upkeep).
- #35 demo refusals keep their own wording (the "Approve Deliberation for the demo space..." line, the "The demo could not start:" prefix).
- #36 a Govern budget outside u32 shows "Choose a valid claim and round budget.", never the raw host error; the question keeps no silent default.
- #37 each known refusal code tells the person what to do; `role_disabled` gets its own advice; the judge author and Inspect provenance read as names, not ids (or the PR says which are kept, and why).
- #38 `scripts/c4_contracts.py`: no bare StopIteration; ids matched exactly.
- #39 positions split on newlines only, as the label says.
- #19 AGENTS.md says `./check.sh` needs the sibling checkouts (accepted risk R1.3); its comments match the script.

Outcomes a user-sim checks on the built page: each refusal above, typed in, shows the sentence the issue asks for; "No, keep it closed" stays one position.
Touches: `ui-src/`, `scripts/c4_contracts.py`, `AGENTS.md`, `check.sh`. No interface change (`deliberation.wit` untouched). spec-check: none, no spec document changes.

Digest: deliberation's page now explains each refusal in a sentence with a next step (not_granted, node_missing and the rest), labels background-task provenance, and checks an open budget before the call; S286 polish #35-#39 and #19 closed. Builder Codex, reviewer Claude; rounds r0 1/0 (F0.ci stale ui/), r1 1/6, r2 0/3 approve + user-sim ACCEPTED; gate CANCELLED x3 until main (template sync, ubuntu gate) was merged in. In flight ~18:45-20:55. Polish #43-#45.

### S296: upkeep: the S288 page polish (deliberation#43, #44, #45) (builder Codex)
Upkeep, builder Codex (cloud), reviewer Claude. Outcomes are each issue's check:
- #45 (polish): in Inspect, a background task's entry names deliberation as a capability, never as a Person, and its Author is readable, not the raw `local/deliberation`; the govern header reads "1 round" for one round.
- #43 (polish): the map's provenance labels (recorded demo, Jev judge) match only at the start of the provenance, so text inside an escaped `role-result:` value never changes a label.
- #44 (polish): the readable-error tests keep the older `value out of range for u32` host form beside the new one, and every known refusal (`not_creator`, `question_archived`, `invalid_kind` included) gives a next step.
Touches: `ui-src/src/` (Inspect, Map.tsx, readableError and their tests), the built `ui/`. No interface changes.
`deputy compares`: the Inspect and govern header wording against FUNCTIONAL; no new design.
Constraints: the PR lists `Fixes #43`, `Fixes #44`, `Fixes #45`.

Done 2026-12-03 (PR #47, rebase a489df39): Inspect names who wrote each entry on real data: Jev-judge and background-task labels read the source after the capability and space, the capability's own entries read as the Deliberation capability with their voice shown, refusals give a next step (#44), and the header counts rounds. Builder codex, reviewer claude. Rounds: r0 F0.ci (kit copy), r1 2/5 (fixtures used strings the logic never produces), r2 0/1 approve; r2 user-sim REJECTED only on a pre-existing open.rs bug outside the slice (deputy: not a rejection of this slice; #48). In flight ~1.2 h of review (PR 23:50 to merge 01:00). Follow-ups #48-#52.

### S300: deliberation upkeep: a refused subject kind breaks every space (#48), S296 polish

Sketched 2026-12-03 01:05 UTC by Deputy Scissors. Upkeep lane. Builder codex, reviewer claude. Exempt from the size rule (upkeep). spec-check: not rerun (fixes behaviour to FUNCTIONAL as written; no spec text changes).
Issues, guards and core first: #48 (core: a subject id whose kind attitudes refuses makes every later api.open and api.answer fail with invalid_kind, in every space), then #49 (pin the caller check), #50 (refusals without a next step), #51 (the "Enable this role" attention line), #52 (raw ids and stale errors on the page).
Outcomes (user-sim, on watane-dev serve with attitudes and the agentic-harness mock):
1. After opening a question on a subject whose kind attitudes refuses, the refusal names the problem and a next step, and later opens and answers in that space and others still work; #48's live red test passes (#48; core).
2. Every logic refusal the page or MCP can hit gives a next step (#50).
3. The attention line no longer reads as the person's own failure, and goes once the role is enabled (#51).
4. The page shows no raw ids for a person's own rows or a question's creator, an open-form error clears when the person moves on (#52), and #49's test pins the caller check.
The PR body lists `Fixes #n` per issue closed, and names any item left open.
Touches: `logic/src/open.rs` and its callers, `ui-src/`, `ui/` (rebuilt), `scripts/`, `tests/`, `factory/tasks/`. Interfaces: none created or changed (C1 declaration as attitudes takes it).
Constraints: no edits outside deliberation; the kit copy is not hand-edited (an attitudes issue if the kit needs a change). `deputy compares`: none (labels and wording only; no layout change).
Digest: a stored subject kind that attitudes refuses no longer breaks deliberation in every space (#48); a skipped proposer is shown in words; a person's own rows read as the person, with no raw ids. Builder Codex, reviewer Claude; r1 2/7, r2 0/7 approve (F1.1 narrowed to F-EXP-8's words, restart -> #55); merged 2026-12-03 02:43 UTC (eafc0349), ~1.6 h in flight. Follow-ups #56-#59. Accepted: C4 refusals reach MCP as bare codes (TECHNICAL 5); role_disabled skip is final (Known limit S300).

### S303: deliberation upkeep, a proposer that was off starts when its role is enabled (S300 follow-ups)

Sketched 2026-12-03 02:46 UTC by Deputy Rock. Upkeep lane, exempt from the size rule. Builder codex (rule 3: S301 codex, S302 claude), reviewer claude. spec-check: not rerun (S300 just read these documents; this slice lifts Known limit S300, adds no rule).
Issues, core first: #55 (core: a proposer step skipped as role_disabled never runs after the role is enabled later), #56 (core: a draft confirmed in Attitudes stays marked agent-assisted, attitudes F-AGT-2), #57 (core: the proposer-off line's words match what happens), #58 (polish: use the kit's AttitudeTable, no copy), #59 (polish: stale open errors, 256-char pin, one judge label, session_refused wording).
Outcomes (user-sim, on the real programs with attitudes, the agent mock and the judge fake):
1. A person opens a question with the proposer role off, enables `proposer-claim` and `proposer-edge` minutes later, and exploration runs on that question; the skip line goes (#55; the review's live test `regress_S300_late_enabled_proposer_runs` passes). Known limit S300 is removed from design/TECHNICAL.md, or narrowed to what still holds.
2. While the proposer is off, the page says so in words about the proposer's state that are true of what happens next (#57).
3. A draft an agent made and the person confirmed in Attitudes shows the agent-assisted mark on the map (#56); the Inspect table is the kit's own (#58).
4. #59's four items are fixed or closed with why. The PR body lists `Fixes #n` per issue closed.
Touches: `logic/` (runner and its retry), `ui-src/`, `ui/` (rebuilt), `tests/`, `design/TECHNICAL.md`, `factory/tasks/`. Interfaces: none created or changed; consumes C1 and C5 as on their main. If #55 needs an interface change (a C1 event for role enabling, say), stop and ask the deputy (BLOCKED) instead of making it.
Constraints: no edits outside deliberation. F-EXP-8 holds: a failed proposer step is skipped and shown.

Digest: a proposer that was off starts when its role is enabled, and the page says plainly why a proposer round was skipped. Builder codex (GPT-6 Sol), reviewer claude; r1 3/6, r2 1/3 (stalled; deputy cut: the session_refused line promises nothing about the future), r3 0/2 approve; merged 2026-12-03 04:3x UTC (PR #61, 80b5ab52), ~1.7 h in flight. Accepted as TECHNICAL known limits: R1.1-R1.4, R2.1 (capped proposer row never retried, like S277.13). Polish -> #62, #63.

### S309: the deliberation page at parity with the design comparison (builder codex)

Sketched 2026-12-03 06:25 UTC by Deputy Rock. Parity lane: the collective-stack stories ST1 to ST4 and ST6 are done, and ST5, ST7 and later wait on the human. Builder codex (rule 3: S307 codex, S308 claude), reviewer claude. Precedents: rating S291, ranking S301. spec-check was not rerun: the design last changed in S303 r2 (4f62d36), whose review read it against the code, and this slice adds no rule. It builds rules already written: F-SHW-D1, F-CRD-5, F-PAG-5, F-PAG-6, and attitudes F-SHW-1 to F-SHW-8.

Story: Bo opens a question in dark mode on his phone. He starts it with one click, and watches the map grow. Each new argument lands with a short motion, pros and cons stand apart under their claim, ranked by weight, and he sees who raised each node. He opens a node to see every stance and impression on it as a number. He takes the next item from the worklist on the page, and he clears his stance or retracts a node he raised. From the feature-by-feature comparison with ComputeNet's agora and deliberate demos (2026-12-02): issues #25 to #31 and #33.

Outcomes (a user-sim checks each on the real programs: deliberation, attitudes, the agentic-harness mock and the C8 judge fake):
1. The page follows the system theme. The kit copy matches attitudes main (Drift, light and dark), the page's CSS uses only `--kit-*` tokens, both schemes pass the kit's contrast test, and nothing moves under reduced motion (#25).
2. Each claim shows its support and attack arguments apart, ranked by weight, with replies nested in place. A new node lands with a short motion, a large mover stays marked for a while, and each node shows who raised it with `VoiceMark`, not by colour alone (#29, #30, #31; F-SHW-D1).
3. A node's detail lists every stance and impression on it as a percentage, naming nodes by their text, not their id (#26). A person can set or clear their stance with a slider there, and retract a node they raised (#27).
4. The worklist is on the page. Cruxes without the person's stance, claims without stances and unconfirmed drafts are always visible, each with an action that does it (#28).
5. One click on the page starts a demo question in a demo space, replayed through attitudes P15 (the capability replays its own cassette), and shows the live map with no trip to the Attitudes page and no ids to copy (#33). The proposer-off and session-refused lines read true (#62, #63).

Touches: deliberation only: `ui-src/` (and its kit copy), `ui/` (rebuilt), `logic/` only as far as #33's replay call needs, `tests/`, the design/TECHNICAL lines that record these parts as missing, and `factory/tasks/`. Interfaces: creates or changes none. `wit/deliberation.wit` stays as it is (`retract` already exists), and C1 and C8 are unchanged. No other deliberation slice is in flight.
Constraints:
- Leaves out #32 (step 2: sway on any node, the exploration queue, the stop reason) and #34 (needs FUNCTIONAL rules first).
- Deputy decision: the one-click demo is in scope now. S269 scoped it to the cassette because P15 was missing. P15 is done (S278, attitudes#41), and rating and ranking run theirs from their own page the same way.
- The judge stays the C8 fake. Real Jev is only a Mac probe with the human.
- `deputy compares`: the map, the node detail and the worklist, light and dark, at 1280 and 375 px, against the agora and deliberate demos (screenshots on the PR). Mac-only: none.

Done 2026-12-03 (PR #65, rebase-merged): Bo starts a demo question in one click, sees pros and cons apart by weight with who raised each node, sets or clears his stance and retracts his raise in a node's detail, and works the worklist on the page. Builder Codex, reviewer Claude, 4 rounds (3/8, 2/6, 1/3, 0/4), ~5.5 h in flight. Follow-ups #68-#72.

### S314 deliberation upkeep: voice labels pinned, raise provenance true, detail readable at 375 (upkeep lane)
Sketched 2026-12-03 09:55 UTC by Deputy Rock. Upkeep slice (exempt from the size rule). Builder Codex (rule 3 would pick Claude; overridden: Claude weekly usage at 92% until 00:00 UTC), reviewer Claude. Issues: #68, #69, #67 (core), #70, #71 (polish).
1. #68: a test pins that a voice-`self` raise reads "Raised by you" in the raiser list and in Inspect. Fixes #68.
2. #69: a test pins that retracting your own raise closes its detail with no "Unknown claim" text. Fixes #69.
3. #70: a raise by another caller never reads "Your own entry"; page raises have neutral provenance and button; role-result entries are not listed as raisers. Fixes #70.
4. #71: at 375 px a node's detail names the claim once and each attitude row is a few lines. Fixes #71.
5. #67: a test names each id it checks for the ids listed in #67; any id with no behaviour behind it is reported in the PR body, not built. Fixes #67.
- Touches: ui-src/, ui/ (rebuilt), tests/; logic/ only if #70's role-result filter needs read.rs. Interfaces: none change.
- Leaves out #72 (parity, needs FUNCTIONAL rules), #34, #32.
- `deputy compares`: the node detail at 375 and 1280, dark and light, against the S309 shots.
Done 2026-12-03 11:05 UTC (deliberation#75, a7e9f74c). Digest: a person sees "you" only on their own voice, page drafts and other callers labelled truly, and a readable node detail at 375 px; the trace of design/FUNCTIONAL pins ids on tests that check them. Builder Codex (GPT-6 Sol), reviewer Claude; rounds r1 3/5, r2 0/4; ~1.2 h in flight. Polish: #76-#81; #71 P3.3 stays open.

### S316 deliberation upkeep: node detail and map polish, label and contract pins (upkeep lane)
Sketched 2026-12-03 11:08 UTC by Deputy Paper. Upkeep slice (exempt from the size rule). Builder Codex (rule 3 would pick Claude; overridden: Claude weekly usage at 93% until 00:00 UTC), reviewer Claude. Issues: #78, #80 (core), #76, #77, #79, #81, #74, #71, #62, #63 (polish).
1. #78, #80: the F-STN-2 contract fails if a raise writes a stance; each partial pin #80 names is tightened or its gap stated in the PR body. Fixes #78, #80.
2. #76, #77: judgeLabel has no dead branch, and a test pins each label rule that stays, including "Drafted from this page" and "From this page". Fixes #76, #77.
3. #79, #81: no raw provenance in the node detail, and a raise row names its caller once; at 375 its marker and text align like the other rows. Fixes #79, #81.
4. #74, #71: a card with no arguments shows no empty For/Against headings; an edge-on-edge target reads as a short phrase; a retracted node shows no "Unknown claim" and the proposer has a waiting state (#71 P3.3). Fixes #74, #71.
5. #62, #63: the proposer-off and session_refused lines say what is true now. Fixes #62, #63.
- Touches: ui-src/, ui/ (rebuilt), tests/, scripts/c4_contracts.py; logic/ only for #62/#63 if their text comes from there. Interfaces: none change.
- Leaves out #72 (parity, needs FUNCTIONAL rules).
- `deputy compares`: the node detail and a map card at 375 and 1280, dark and light, against the S314 shots.
Done 2026-12-03 13:00 UTC (deliberation#83, rebase). Digest: raise labels read true (you, proposer session, a person) with no raw provenance; failure lines never say 'Unknown claim'; empty For/Against headings and the leaf divider gone; F-STN-2 contract pins that a raise writes no stance; CI pins attitudes main 094de11b. Builder Codex (rule 3 override), reviewer Claude r1 2/7, deputy check of answers; ~4 h in flight (kit pin drift). Accepted risk AR1.1 (no waiting state when the proposer is enabled late). Polish left: #85.

### S320 deliberation upkeep: every design/FUNCTIONAL id pinned or reported, Crux badge and edge wording (upkeep lane)
Sketched 2026-12-03 13:05 UTC by Deputy Rock. Upkeep slice (exempt from the size rule). Builder Codex (rule 3 would pick Claude; overridden: Claude weekly usage at 94% until 00:00 UTC), reviewer Claude. Issues: #84 (core), #85 (polish).
1. #84: each id #84 lists is named by a test beside the assertion that checks it (F-CRD-7, F-CRD-8, F-DEL-4, F-DEL-5, F-EXP-3 to 7, F-EXP-9, F-JDG-1, F-JDG-4, F-MAP-3, F-MAP-4, F-PAG-4, F-PAG-5, F-ROL-1, F-SHW-D4 to D7, F-STN-1, F-STN-3, F-TRN-1 to 6, F-USE-1, F-USE-4, F-WLS-1, F-WLS-2, and the claimed F-CRD-5, F-EXP-1, F-PAG-6); each one with no behaviour behind it is listed in the PR body with why, not built (the deputy places it). The partial pins S316 left (F-CRD-1, F-CRD-4, F-EXP-8, F-MAP-5, F-ROL-2, F-JDG-3, F-SHW-D2) are tightened or listed the same way. Fixes #84.
2. #85: at 375 px the Crux badge reads "Crux" on one line; an argument line in the node detail names its link once (no "X supports R via X supports R"); an edge-on-edge target reads as the link it disputes, not as its source claim. Fixes #85.
- Touches: tests/, scripts/c4_contracts.py, logic/ tests, ui-src/ (Map.tsx, tests), ui/ (rebuilt). Interfaces: none change.
- Leaves out: #72 and #25 to #34 (parity, needs FUNCTIONAL rules or their own slice).
- `deputy compares` a leaf card and the node detail at 375 and 1280 against the S316 shots.

Done 2026-12-03 (PR #87, b7bca232): F-CRD-8 and F-PAG-4 pinned, S316's partial ids marked (part) with what is missing, the Crux badge on one line, and an edge-on-edge target that reads as the link it disputes. Builder Codex, reviewer Claude, 1 round (3/4) + deputy check and compare. #85 is done; #84 stays open for the ids still unbuilt; polish #88. About 3 h in flight, of which about 1.5 h was an unsent answer brief.

### S328 deliberation: a node you can read (values in the detail, who raised it, pros and cons apart, dark scheme, cruxes that fit)
Sketched 2026-12-04 03:20 UTC by Deputy Scissors. Builder Claude (rule 3: S326 and S327 are Codex), reviewer Codex. Issues: #26, #31, #29, #25, #88 (ui-parity and polish; the build team closes any one already fixed on main with the commit that fixed it).
1. #26: a node's detail shows each stance and impression with its value, author, voice and basis. F-CRD-5. Fixes #26.
2. #31: each card names who raised it with the kit's voice mark, so people and agents differ without relying on colour. F-STN-2, attitudes F-SHW-7. Fixes #31.
3. #29: under each claim, the arguments for and against sit apart, replies nested under what they answer, each list ordered by weight, with a count ("2 for, 1 against"). F-CRD-5. Fixes #29.
4. #25: the page follows the attitudes kit's dark scheme and reduced motion (kit copy equal to attitudes main). Fixes #25.
5. #88: at 375 px an edge crux in 'What would change the answer' fits in at most two lines, and an edge's detail sets the disputed link apart ('X argues against [Y supports Z]'). Fixes #88.
- Touches: ui-src/ (page, tests), ui/ (rebuilt); logic only where a read lacks a field the page needs (additive). Interfaces: every record other mods import stays as on main.
- Leaves out: #27 (retract from the page waits on the same C1 voice question as ranking S327: the human decides), #28, #30, #32, #33, #34 (needs a spec rule), #72.
- `deputy compares` a node detail, the map with pros and cons, and the crux list at 375 and 1280, light and dark, against the agora and deliberate demos named in the issues.

Done 2026-12-04 (PR #90, cce3655b): a node's detail shows each stance and impression once, in a table with value, author, voice, basis, state, provenance and history; cards name who raised them with the voice mark; pros and cons sit apart by weight with counts; dark scheme; an edge crux fits two lines at 375. Builder Claude, reviewer Codex, 1 round (0/2) + deputy compare changes(2) answered in r1. ~1.2 h in flight. Polish -> #91. Accepted risk: AR4.1 (page raises in the capability voice).

### S331 deliberation: see what to look at next (worklist in place, sway on any node, why exploration stopped, what moved)
Sketched 2026-12-04 04:55 UTC by Deputy Rock. Builder Claude (rule 3: S329 and S330 are Codex), reviewer Codex. Issues: #28, #32, #30 (ui-parity, each with spec rules). Parity lane: the main line waits on the human (ST5 signing).
1. #28: the worklist shows in place on the page: cruxes without your stance, claims without stances and unconfirmed drafts are always visible, each with its action (the kit's Worklist). attitudes F-SHW-5, F-WLS-1. Fixes #28.
2. #32: sway with its direction on any node, on hover or focus (F-SHW-D4); the exploration queue with a "now" line and Auto / Expand / Stop per claim (F-SHW-D5); why exploration stopped (threshold or budget) and the budget used. Fixes #32.
3. #30: a new node lands with a short motion, large movers stay marked for a while, numbers glide; none under reduced motion (F-SHW-D1, attitudes F-SHW-2). Fixes #30.
- Touches: ui-src/ (page, tests), ui/ (rebuilt); logic/ only where a read lacks a field the page needs (additive). Interfaces: C4 `deliberation.wit` additive only; every record other mods import stays as on main.
- Leaves out: #27 (retract link, after attitudes S329), #72 and #91 card density (need a FUNCTIONAL rule first), #33, #34.
- `deputy compares` the worklist, a node's sway and the exploration queue at 375 and 1280, light and dark, against the deliberate and agora demos named in the issues.

Done 2026-12-04 06:45 UTC (deliberation#93, rebase). Digest: a person sees what to look at next on the page: the worklist in place with Take item, sway with its direction on any node, the exploration queue with a now line and Auto / Expand / Stop per claim, why exploration stopped and the budget used, and new and moved nodes marked (no motion under reduced motion). Builder Claude, reviewer Codex, 3 rounds (r1 2/1, r2 0/0 + deputy D2.1 nested cards one word wide beside the worklist column, r3 0/1). Deputy compare at 375/1280 light/dark on a stubbed host (Codex user-sim could not open the preview over http). Fixes #28 #30 #32; polish https://github.com/civic-tech-pioneer/deliberation/issues/103. About 2 h in flight.

### S336 deliberation: exploration that sorts and steers (order of work step 2)
Sketched 2026-12-04 07:05 UTC by Deputy Scissors. Builder Claude (rule 3: S333 and S335 are Codex), reviewer Codex. Main line: VISION order of work step 2 (value of information), D4. Issues: #98, #94 (F-DEL-4 part), #100 (F-ROL-1 part). spec-check: spec-lint only at 44dc381 (PASS, warnings only; deliberation not yet adopted to `[spec] levels`).
Alice opens a question with two proposers and the sorter enabled and lets exploration run.
1. Each round asks each proposer in turn for arguments for and against one node, the second seeing the first's; the sorter sorts every proposal into add, duplicate, replace, merge, refine, other side, undercut or drop, and the node shows what each proposal became. F-EXP-1, F-EXP-3, F-ROL-1.
2. Replace and merge never touch a node a person raised or took a stance on; a proposal the sorter rejected for a node is not proposed for that node again. F-EXP-4, F-EXP-9.
3. A link (edge) gets rounds like a claim: its arguments say why it holds or fails, never whether its source is true. F-EXP-5.
4. The next round goes to the node with the highest value of information, halved for each round it already had; exploration stops when every node is below the threshold or the budget is spent, and the page and `api` say which. F-EXP-6, F-EXP-7.
5. Pause, resume and stop: stop cancels queued rounds and lets rounds in flight finish; nothing a stopped round would add appears after it finished. F-DEL-4.
- Touches: logic/ (exploration, sorter), wit/ only additive (C4 `deliberation.wit`), ui-src/ + ui/ only for showing what a proposal became and the stop reason. Interfaces: C4 additive; records other mods import stay as on main.
- Constraints: agent roles run on the scripted mock (recorded cassettes) for tests and user-sim; Jev/real providers are not needed to accept. The F-DEL-5 creator choices and F-WLS-2 (step 5) stay out. Each id is named in a test beside its assertion; the PR closes #98 and says `Refs #94 #100` (ids stay open there).
- `deputy compares` only if the node view changes visibly: the node with its sorted proposals at 375 and 1280, light and dark, against the deliberate demo.

Done 2026-12-04 10:10 UTC (deliberation#105, rebase). Digest: a person lets exploration run with two proposers and the sorter: each proposal shows what it became (add, duplicate, replace, merge, refine, other side, undercut, drop), the next round goes to the node with the highest value of information, links get rounds like claims, and pause, resume and stop behave (a stopped round adds nothing after it finished); the page and api say why exploration stopped. Builder Claude, reviewer Codex, 3 rounds (r1 2/2, r2 0/0 + deputy D2.1 result link boxed and centred, r3 0/1; user-sim r3 misread D2.1, overruled by the deputy). Known limit S336.2 (rapid A-B-A page-response race). Fixes #98, Refs #94 #100; polish https://github.com/civic-tech-pioneer/deliberation/issues/106. About 3 h in flight.

### S343 deliberation: a transcript becomes part of the map (order of work step 3)
Sketched 2026-12-04 10:15 UTC by Deputy Paper. Builder Codex (rule 3: S340 and S342 are Claude), reviewer Claude. Main line: VISION order of work step 3 (transcripts); folds in #27 (retract from the page), since F-PAG-5 names both. Issues: #99, #27, #102 (F-PAG-5 part). spec-check: spec-lint only at 2927c7f (PASS, warnings only; deliberation not yet adopted to `[spec] levels`).
Alice pastes the transcript of a meeting with Bob and Eve into a question she has open, maps "Alice" to herself and the others to nobody, and reads the map that comes out.
1. She pastes or opens a transcript (JSONL or "Name: text") and maps each speaker label to herself or to nobody; members wait for step 5. F-TRN-1.
2. The extractor finds claims, "X because Y" supports and stances by its rules and, only if she consents, by an agent (the scripted mock in tests and user-sim); an item it rejects is listed with its reason. F-TRN-2.
3. What she said becomes drafts in her name that only she confirms; what an unmapped speaker said is raised in the extractor's voice, never with a stance, marked "said by Eve, turn 12". F-TRN-3, F-TRN-4.
4. Each node from the transcript shows its utterances (transcript, turn, speaker), with the quote only if she allowed quotes; importing the same transcript again gives the same map and does not ask the agent again. F-TRN-5, F-TRN-6.
5. From the page she imports a transcript, gives and clears her stance on a node, and retracts a node she raised. F-PAG-5.
- Touches: logic/ (extractor, transcript store, import), wit/ only additive (C4 `deliberation.wit` gains `import`, as TECHNICAL 5 names it), ui-src/ + ui/ (transcript beside the map, speaker mapping, utterances on a node, stance clear and retract). Interfaces: C4 additive; records other mods import stay as on main; drafts and retract through C1 as on main.
- Constraints: agent extraction runs on the scripted mock (recorded cassettes) for tests and user-sim; no real provider is needed to accept. Speakers mapped to members (step 5) stay out; a confirmed stance is cleared through the attitudes link as decided in D-S309b. Each id is named in a test beside its assertion; the PR closes #99 and #27 and says `Refs #102`.
- `deputy compares` the transcript beside the map, a node's utterances and the stance clear and retract controls at 375 and 1280, light and dark, against the dialogue and agora demos (`../computenet/demo/dialogue`, `demo/agora`).

Done 2026-12-04 13:45 UTC (deliberation#108, rebase, c6841769). Digest: a participant pastes or opens a meeting transcript, maps each speaker to themself or nobody, and imports it; its claims, "because" relations and stances become drafts in the speaker's name or extractor-raised nodes, each line shows its claims beside the map, opening one brings its detail (utterances, quote only with consent, stance controls) into view, and withdrawing quote consent erases stored quotes; a stance on a page raise can be retracted (#27). Builder Codex, reviewer Claude; 3 rounds (r1 7/9, r2 1/8 stalled -> deputy narrow ruling, r3 deputy compare 1/1, checked by the deputy). Closes #99 #27, Refs #102; leftovers #109 (incl. the disagree-because ruling). About 3.5 h in flight.

### S352 deliberation: consensus over several semantics and the research view (order of work step 4)
Sketched 2026-12-04 13:50 UTC by Deputy Rock. Builder Codex (rule 3: S350 Codex, S351 Claude), reviewer Claude. Main line: VISION order of work step 4 (framing and semantics), after S343 (step 3). Issues: #97 (F-CRD-7), #102 (F-SHW-D6 part). spec-check: spec-lint only at c684176 (PASS, warnings only; deliberation not yet adopted to `[spec] levels`).
Story: Alice opens a deliberation and, beside the answer under DF-QuAD, sees a consensus over several semantics and how far they disagree; a research view shows, per root and per node, each semantics' credence behind that consensus.
1. Every node gets a credence vector over `dfquad`, `wlo`, `jnb`, `woe` and `glo` on the same base (formulas: Deputy decisions, S352 BLOCKED), and each root shows the consensus (σ of the mean logit over `wlo`, `jnb`, `woe`) and its spread [min, max] over those five layers next to its DF-QuAD credence (F-CRD-7).
2. A research view on the page shows, for each root and for an opened node, each semantics' value, the consensus and the spread, under the reader's current lens (F-SHW-D6).
3. Callers read it through the interface: `answer` with a named catalog semantics returns that layer's root credences, and the consensus and spread are readable too (F-CRD-8 for the new layers); `dfquad-1` stays the default and answers as before.
- Touches: `logic/` (aggregates, read path), `wit/` (`answer` semantics and a consensus read: additions only, compatible), `ui-src/` + `ui/` (root and research view), design/TECHNICAL.md 4 and 7 where the code settles a detail.
- Interfaces: deliberation's public WIT gains semantics values and a consensus read; no existing call changes meaning (triage and other callers keep `dfquad-1`). Contract tests in `scripts/c4_contracts.py`.
- Constraints: consensus feeds nothing inside (TECHNICAL 4); cycles stay specified for `dfquad` only, so a cyclic map shows the catalog layers as unavailable rather than guessing; exploration, VoI and cruxes keep using DF-QuAD.
- Left out: `euler`, `qe`, `mlp` (no formulas pinned yet: https://github.com/civic-tech-pioneer/deliberation/issues/112); "readings" as roots (TECHNICAL's `deliberation.setup` framing names them, but FUNCTIONAL has no rule for them yet: a spec question for the human, not built here); several people (step 5).
- `deputy compares` the root answer block and the research view at 375 and 1280, light and dark, against main and computenet's semantics or research screen if one exists.

Done 2026-12-04 (PR #111, b6f8d7ed): a reader compares DF-QuAD with WLO, JNB, WOE and GLO on every active node, sees consensus and spread beside each root answer, and opens the research view for the roots and the selected node; callers read named layers and research. Formulas pinned by the deputy ruling; euler, qe, mlp cut to #112. Builder Codex, reviewer Claude; 1 round (0/6) after one BLOCKED; deputy compare 375/1280 light/dark: polish only. Polish #114. About 1 h 45 min in flight.

### S360 deliberation: an outside agent gives impressions, and a muted voice leaves the answer (requirements #96, #100, #101, #94 part)
Sketched 2026-12-04 14:50 UTC by Deputy Paper. Main line: steps 1-3 requirements left unbuilt (they rank above step 4's readings, which wait on the human, and step 5). Builder Claude (rule 3: S357, S358, S359 Codex), reviewer Codex. deputy compares (node detail, transcript lines).
1. A caller gives an impression on a node through C4 (`impression`: per-mille, model, outside-knowledge counting 500, as TECHNICAL 2's kinds table says); it is stored as an assessment with provenance naming the caller, and the judge label reads "judge (X) for P". F-USE-1, F-JDG-1.
2. The impression shows in `inspect`, in the node detail and under the lens, counted as an assessment (a lens of opinions only leaves it out). F-JDG-1, F-STN-3.
3. The creator mutes a voice or switches judges off and the answer and the map drop its entries; an end-to-end test shows the answer change. F-DEL-5, F-ROL-1.
4. Through `api`, a newer stance replaces the older and an agent-voice stance is retracted. F-STN-1 (agent-voice part).
5. On the page, a transcript line highlights the claims it raised on the map (claim to lines is built). F-SHW-D7.
- Touches: wit/deliberation.wit (one additive function), logic/ (writes, read), ui-src/ and ui/ (node detail, transcript), scripts/c4_contracts.py, design/TECHNICAL.md 5 (record the call in the WIT section).
- Interface: C4 public, additive only (TECHNICAL 5: "their later addition is compatible"); no existing call changes. The first task writes the signature into TECHNICAL 5.
- Leaves out: `take` and worklist claims, several named judges each in its own voice (F-JDG-4, known limit D-S269), facilitator and `ask` (F-WLS-2, step 5), confirming person stances or drafts on the page (D-S309b), the typed live demo (F-PAG-6, #33), readings as roots.
- Pins on the way: tests name F-DEL-4, F-MAP-3, F-MAP-4, F-STN-3, F-USE-4 where they already check them (built; the trace lists them).
- spec-check: not run this sketch (no spec rule changes; TECHNICAL 5 foresees the call).

Done 2026-12-04 (PR #116, 0ee806a1): an outside agent gives impressions through C4 and they show in inspect, the node detail and the lens; muting a voice or turning judges off changes the answer; newer stances replace older ones and agent-voice stances can be retracted; a transcript line highlights its claims on the map. Builder Claude, reviewer Codex; 1 round (0/2). Polish #117 (two direct tests, three layout notes from the deputy compare). About 3 h 20 min in flight. Suite times not recorded.

### S365 deliberation upkeep: a disagreeing reason attacks, a claim leads back to its lines, and the polish of S328 to S360 (#109 #117 #114 #106 #103 #91) (upkeep lane)
Sketched 2026-12-04 16:55 UTC by Deputy Rock. Builder Codex (rule 3: S363 Claude, S364 Codex), reviewer Claude. Upkeep lane, exempt from the size rule. No spec-check: the only spec change is the P2.1 rule, which a deputy decision already took (#109).
1. #109 P2.1 (core): in a line read by rule, "I disagree that X because Y" makes Y attack X; a plain "X because Y" still makes Y support X. design/TECHNICAL.md 4 states the rule, and the transcript contract test checks it.
2. #109 F-SHW-D7, second half (core): from a claim on the map, a person reaches the transcript lines it came from, and those lines are highlighted (S360 built the other direction). F-SHW-D7.
3. #117, #114, #106 (polish): add the direct tests these issues name, covering catalog, read, writes, identity (one author cannot edit another author's node), role fields and the sorter's writes. Record the S352 WIT in design/TECHNICAL.md 5. When the research view opens, it scrolls into view and takes focus. Its selected node is labelled.
4. #103, #91 (polish): a browser layout test at 375 and 1280 px measures what a CSS model only guesses today: the width of argument cards at six reply levels, the two-line crux clamp, the transcript box that is cut off at the bottom (#117 c), and the selected-line frame (#117 b). It runs as a CI job. The reduced-motion rule is exercised.
5. Requirement issues #94, #95, #96, #100, #101, #102: close each one whose ids a test now names, and trim the others down to the ids still open.
- Touches: logic/ (transcript, catalog, read, writes, identity), ui-src/ and ui/ (map, research view, transcript), scripts/c4_contracts.py, design/TECHNICAL.md 4 and 5, .github/workflows/ (the browser job). Interfaces: none change; the WIT is only recorded.
- Leaves out: #109 P2.7 (rough feel, needs a design call) and P2.8 only if it grows; #112 (formulas still to pin); #72, #34, #33 (need a FUNCTIONAL rule); F-TRN-1 waits for VISION step 5.
- `deputy compares`: the research view at 375 px, the claim-to-lines highlight, and the transcript box, each against main.

Done 2026-12-04 (PR #119, 42a594d8): a disagreeing reason now attacks, a claim frames every line it came from, and the S328 to S360 polish is fixed with direct tests that fail on their mutants. Closes #95 #101. Builder Codex, reviewer Claude; 3 rounds (4/6, 2/6, 0/2) + deputy compare. Accepted: AR2.1 (transcript box past the side panel at 1280 px, #117 c; design/TECHNICAL 6). Polish: #121. ~4.5 h in flight.

### S369 deliberation upkeep: logic pins and refusal tests, map writes per sorter outcome, browser-measured layout (upkeep lane)
Sketched 2026-12-04 21:15 UTC by Deputy Scissors. Upkeep slice (exempt from the size rule). Builder Claude (rule 3: S367 and S368 are Codex), reviewer Codex. Issues, core first: #109 (core), #121, #117, #114, #106, #103, #91 (polish). The build team closes any one already fixed on main with the commit that fixed it, and lists `Fixes #<n>` for each other one.
1. #109: P2.8 the duplicated `*_with_source` helpers are consolidated if it stays small, else the PR body says why not; P2.7 (rough transcript panel and detail) is cut to a design question in the PR body, not built. F-TRN-1 waits for VISION step 5, as the issue says.
2. #121, #117, #114, #106: each listed test exists beside the code it pins (counted_stances' active-node step; direct out-of-map refusal; computed results with judges off and back on; F-MAP-4 cross-author edit refused; catalog AC1/AC2 and read.rs tests; each sorter outcome's map writes and retractions; all declared role fields and the empty and unknown-question `api.proposals` paths); the two self-checking asserts of writes.rs:409-414 are gone; design/TECHNICAL 5 records the S352 WIT.
3. #103, #91: one browser layout test in Chromium at 375 and 1280 measures, rather than models, that every argument card's text box at six reply levels is at least 200 px wide and that the edge-crux clamp is two lines; it runs in CI. The reduced-motion path is exercised by a test. Tall argument cards (#91's first point) are a design question in the PR body, not built.
- Touches: logic/ (tests, the helpers), ui-src/ (tests, a browser test runner), ui/ (rebuilt only if ui-src changes), tests/, design/TECHNICAL.md 5, CI workflow for the browser test. Interfaces: none change.
- Leaves out: #72, #33, #34 (parity, need FUNCTIONAL rules); requirement issues #94, #96, #100, #102, #112.
- Guards: none open.

Done 2026-12-04 (PR #123, rebase 33741ff7): the logic and refusal pins of #121 #106 #103 #91 have direct tests (F-MAP-4 cross-author write by a second author, cyclic answer per catalog layer, browser-measured card widths in CI); #109 #117 #114 partly done, left open. Builder Claude, reviewer Codex; 2 rounds (2/0, 0/0). In flight ~1.5 h (sketch 21:15, merge 22:42). r1 user-sim inconclusive (preview would not open); r2 accepted.

### S376 deliberation: step 1 closed out: stop, judge governance, page confirmation (main line)
Sketched 2026-12-05 02:55 UTC by Deputy Scissors. Main line, VISION order of work 1 ("One person, one question"): the open remainder of #94 and of #102's F-PAG-5. Smaller than the size rule because it closes step 1's last gaps; each outcome may need a fix where the behaviour turns out missing. Builder Codex (rule 3: the last two, S374 Codex and S375 Claude, include Claude, so Codex), reviewer Claude. spec-check not run: it pins and, where missing, builds existing ids, with no spec change.
1. F-DEL-4: a participant who stops exploration while a round is in flight sees that round finish and land its results, and no queued round starts after the stop; pause holds queued rounds and resume releases them. A test names `f_del_4` and carries `// F-DEL-4` and fails if a queued round runs after stop or an in-flight round is dropped. Fixes the F-DEL-4 part of #94.
2. F-DEL-5: the deliberation's creator turns a role and a judge on and off and mutes and unmutes a voice, and the next round follows each choice; another participant who tries any of these is refused and nothing changes. Tests name `f_del_5` with `// F-DEL-5`, one per case (role, judge, muted voice, non-creator). Fixes #94.
3. F-PAG-5: on the page, a person confirms a draft and imports a pasted transcript, and the map shows the confirmed claim and the imported drafts; one browser journey test, in CI, carries `// F-PAG-5`. #102 stays open for F-PAG-6 (the typed live demo).
- Touches: logic/ (the round queue and governance checks, if a behaviour is missing; tests), ui-src/ and ui/ (only if the confirmation or import path on the page is broken; the journey test), tests/. Interfaces: none change; a WIT or `api.*` change needs the deputy first.
- Leaves out: F-PAG-6 live typed demo (#102), F-JDG-4 several judges (#96), F-WLS-2 (#100, step 5), the catalog layers (#112, blocked on formulas), the polish of #109 #114 #117.

Done 2026-12-05 (PR #125, rebase 1c7da1d): step 1 closed out: a creator stops a deliberation, governs its judges, and confirms on the page; a non-creator cannot govern, steer, pause, resume, stop or archive. Builder Codex, reviewer Claude, 2 rounds (r1 2/7 F1.1 F1.2 tests that could not fail; r2 0/2 approve, user-sim ACCEPTED). In flight 02:55 to 04:33 UTC (~1.6 h). Polish -> #126.

### S380 deliberation upkeep: #126, #117, #114, #109 (upkeep lane)
Sketched 2026-12-05 04:36 UTC by Deputy Paper. Builder Codex (rule 3: S378 Codex, S379 Claude), reviewer Claude. Upkeep: no spec-check.
Outcomes are each issue's check, core first:
1. #126 (core): going back from Attitudes keeps the map on the real page (P1.3); the pending note leaves once the draft is confirmed elsewhere (P1.6); the F-PAG-5 journey's assertions fail under the hand mutations the S376 r1 review lists (P1.2); S376 r2 P2.1 (Jev off in `tick`) and P2.2 (the wrappers' `?`) pinned, each shown red under its mutation.
2. #117 P1.1, P1.2 and #114 P1.1 to P1.6: each item's test or fix as the issue states; new tests shown red under a mutation.
3. #109: P2.8 (duplicated `*_with_source`) only; P2.7 (transcript panel feel) needs a design call and stays open (say so on the issue).
4. #94: if main's tests name F-DEL-4 (in-flight stop) and F-DEL-5 (judge governance) and they hold, close it with the S376 merge commit 1c7da1d; else list what is left on it.
- Touches: deliberation only: `logic/src/` (read.rs, writes.rs, identity.rs, catalog.rs, runner.rs), `ui-src/` (Map, journey tests), `ui/` (rebuilt), `design/TECHNICAL.md` section 5. Interfaces: none change.
- PR body: `Fixes #126`, `#117`, `#114`; #109 stays open with P2.7.
- `deputy compares` the map after Back from Attitudes and the stance panel at 375 and 1280 against main.

Done 2026-12-05 (PR #128, rebase dd12a6e): upkeep #126 #117 #114 #109(P2.8): demo Back keeps the URL, the pending note clears by the right node, the Worklist no longer covers the transcript at 1280 px, F-MAP-4 kept-subject pinned. Builder Codex, reviewer Claude, 2 rounds (r1 3/8, r2 0/4 approve; accepted: pending note per page session, typed-space race). Polish -> #129. In flight ~04:20 to 06:50 UTC.

### S386 deliberation: the live demo on a question the viewer types (main line, #102, #33)
Sketched 2026-12-05 07:00 UTC by Deputy Rock. Builder Codex, reviewer Claude. spec-check: Sonnet survey at origin/main after S380 (no Codex confirm): no interface change needed; one contradiction, settled below. Smaller than 1,500 lines on purpose: it is the last open F-PAG requirement; the area's other open ids need their own decisions (#96 per-judge voice, #100 facilitator, #112 catalog formulas).
1. On the deliberation page a person types a question and starts the demo; deliberation opens it in a demo space with the proposer roles and the default judge governing it, and the map fills live: proposer-voiced claims arrive and a judge-labelled impression appears, with nothing stamped recorded. F-PAG-6.
2. What stands between the click and the first claim is shown on the page, never a dead wait: a missing Attitudes grant or a disabled role links to the Attitudes page and the demo resumes after it; a proposer not yet picked up and a judge not available each show their line; the run ends in a visible end state within its small budget. F-PAG-6, known limits S309.1 and AR1.1 narrowed where the page can now say it.
3. The recorded one-click run stays, named the offline preview: design/TECHNICAL.md's "Demo seed" paragraph and the S309/S316 claims say it previews F-PAG-6 and does not deliver it; FUNCTIONAL wording only if the two need telling apart for a person. Outcomes 1 and 2 run on the scripted mock provider and the C8 fake (no real model); a contract test drives a typed question end to end. F-PAG-6.
4. If after S380 any part of F-PAG-5 (confirm drafts, import a transcript from the page) has no browser journey that fails under its mutation, add it; else say so in the PR. F-PAG-5. Fixes #102, #33 when 1 to 4 hold.
- Touches: ui-src/src (Demo, App, tests), ui/, ui-src/scripts (journey), scripts/test_c4_contracts.py or tests/, design/TECHNICAL.md (demo seed, known limits); logic/ only for a convenience path that composes existing calls. Interfaces: none change: compose `open`, `govern` (roles, judges), `map`, `list`; a new C4 call or a C1/C8/C5 change is BLOCKED, not built. `deputy compares` the demo page with the design.
- Leaves out: several judges (#96), facilitator (#100), real Jev quality (the Mac probe), #129.

Done 2026-12-05 09:58 UTC (deliberation#131, rebase, a0307184). Digest: a person types a question and clicks Explore live; two proposers and the Jev judge explore it in a demo space and the map fills live, with every wait (Attitudes grant, disabled role, proposer not picked up, judge unavailable) shown as a line that links on; the recorded shade-trees run stays as the offline preview. Builder Codex, reviewer Claude; 3 rounds (3, 2, 0/6) + deputy compare 375/1280 (passes). Cut at r2: the Demo's own live status line (the map owns live status). Accepted: AR3.1 (another caller's retry of a refused preview stays refused, not_creator). user-sim P3.3 ruled polish. Polish #132. About 3 h in flight. Closes #102 #33.

### S392 deliberation: upkeep after S380 and S386 (upkeep lane; #132, #129, #109)
Sketched 2026-12-05 10:00 UTC by Deputy Rock. Builder Codex, reviewer Claude. Upkeep: exempt from the size rule; no spec-check (no requirement changes).
1. core: a refused offline preview no longer leaves a paused question in the viewer's live list ("your live questions stay separate"), and a successful retry resumes that question with a test that fails when the resume is deleted (#132 P3.3, P3.1).
2. core: the S380 pins hold under their mutants: Jev off at tick, transcript import provenance and basis, the agent 'because' path, catalog non-finite bases (#129 P1.1, P1.3, P1.5).
3. polish: gate cost and flake risk: the 8 s sleep cut to what FIRST_TICK_MS needs, the c4 state-unchanged race, the unwired regress script wired or deleted, the journey reload dropped (#132 P3.2, #129 P1.2, P1.8).
4. polish: #132 P3.4 to P3.6 (role names, the misnamed Demo test, the WIT-checked mock), AR3.1 recorded in design/TECHNICAL known limits, and #109 P2.8 if the consolidation stays small; #109 P2.7 (transcript panel design) stays open.
- Touches: logic/src (demo, jobs, runner, transcript, catalog, writes), scripts/, ui-src/src (Demo, tests), ui-src/scripts/journey.mjs, design/TECHNICAL.md (known limits only). Interfaces: none change. Fixes #132, #129; Refs #109.
- Leaves out: #96, #100, #112 (requirements with their own decisions).
- Done 2026-12-05 14:10 UTC, PR #134 e7bd05c4. A refused offline preview no longer leaves a question in the live list; a second proposer's skip names it. Builder Codex, reviewer Claude, 2 rounds (r1 2/7, r2 0/7). ~4 h in flight. Leftovers #135.

### S414 deliberation: open a question with readings (order of work step 4 follow-up; main line)
Done 2026-12-07 (#138, 0661d57a): Alice opens a question with one to three readings and sees an answer per reading; a calling mod does the same through C4 `open-readings`. Builder Codex (GPT-6 Sol), reviewer Claude; rounds r1 3/7, r2 0/3; about 1 h in flight. Polish: #139, #140.
Story: Alice is not sure what a question means, so she opens it with two or three readings instead of positions, and sees the answer for each reading.
1. On the page, Alice opens a typed question with two or three readings; the map shows each reading as a root, and the answer shows a credence per reading (F-DEL-6, F-PAG-2).
2. A calling mod opens a deliberation with readings through C4; the same reading text under another question is a different node, while an ordinary claim raised under both stays one (F-DEL-6, F-MAP-1, F-MAP-5).
3. Opening with both positions and readings, or with more than three readings, is refused with a named error; opening with neither keeps the question as the one root, and opening with positions works as before (F-DEL-6, F-DEL-2, F-DEL-1).
4. A reading root takes stances, arguments, cruxes, sway and the research view like a position root, so exploration runs on a readings deliberation unchanged (F-DEL-6).
Touches: wit/deliberation.wit (C4, public), logic/, ui-src/ and ui/, tests/, design/TECHNICAL.md.
Interface: C4 gains readings at open, additively (Deputy decisions, S414): `open` keeps its signature, so no caller breaks. `deliberation.setup` already carries framing `readings`.
Constraints: TECHNICAL 5 uses a bare "readings" for semantics values (spec-check J6 drift on a1add55): the build renames those to "semantics readings" when it writes the readings design into TECHNICAL, and moves "Readings as roots" out of Not designed yet. No new semantics, no change to the catalog. Builder Codex (rule 3), reviewer Claude. spec-check a1add55: 0 critical, 0 high, 1 medium (that J6), 6 pairs.

### S415 deliberation: the other three catalog layers (euler, qe, mlp)
Sketched 2026-12-07 ~01:50 UTC by Deputy Rock. Builder Codex, reviewer Claude. Why: it finishes order-of-work step 4 (design/VISION.md:102-103) and closes #112; the S352 ruling cut these three "until pinned", and they are pinned in the prototype: computenet `demo/agora/src/main/kotlin/civictech/agora/semantics/Catalog.kt:153-181` (`EulerBased` 1 − (1 − b²)/(1 + b·e^E); `QuadraticEnergy` b − b·h(−E) + (1 − b)·h(E), h(x) = max(0,x)²/(1 + max(0,x)²); `MlpBased` σ(lg b + Σ supports − Σ attacks); E = Σ supports − Σ attacks as that file's `net`). Smaller than the size rule: it closes the step, and step 5 waits on attitudes' shared spaces (cross-project), so this is the main line's only ready work.
1. A reader opens a question's research view and sees `euler`, `qe` and `mlp` beside the five built layers, each with a credence per node; the spread covers all eight; the consensus stays over `wlo`, `jnb`, `woe` (S352 ruling) (F-CRD-7).
2. A calling mod asks `answer` with `semantics` set to each new layer and gets that layer's number, and `research` gives each node's value per layer; a cycle returns `semantics_unavailable` (TECHNICAL.md 2) and a base outside the range is clamped, never NaN (F-CRD-1, F-CRD-4, F-CRD-7).
3. A hand-computed fixture per layer (support, attack, an attacked edge, a cycle) matches the prototype's formulas, and each fails under a mutation of its formula.
- Touches: `logic/` (the catalog), `ui-src/` (the research view's layer list only), `ui/` rebuilt, tests; `design/TECHNICAL.md` 4 "Catalog" (pin the three formulas, citing the prototype file), `design/FUNCTIONAL.md` (drop "`euler`, `qe` and `mlp` await pinned formulas (issue #112)").
- Interfaces: none change; `semantics` already takes a layer name. An edge's strength per layer is that same layer applied to the edge, as for the other layers.
- Constraints: no other new semantics; consensus members unchanged; copy each formula exactly (euler is not a log-odds form). May fix upkeep #139 and #140 on the way. `Fixes #112`. No Mac outcome.

Digest: a calling mod or participant can ask `answer` under Euler, QE and MLP besides the earlier layers, and the research spread covers eight methods (closes step 4, Fixes #112). Builder Codex, reviewer Claude: r1 1/5 (a qe mutant survived: off-half base test added), r2 0/2 approve (user-sim ACCEPTED, adversary not run: no boundaries). Polish #143. Merged --rebase f5538b12 2026-12-07 ~03:00 UTC.

### S417 deliberation: upkeep: leftovers of S343, S386, S392, S414, S415 (#135, #132, #139, #140, #143, #109 P2.8)
Sketched 2026-12-07 ~02:45 UTC by Deputy Paper. Upkeep lane: the next main-line step (VISION step 5, the facilitator #100) waits on attitudes shared spaces, so this lane takes the standing upkeep. Builder Claude, reviewer Codex.
1. A `proposer-2 skipped:` issue reads like a `proposer skipped:` one (advice and the proposer's name), and is cleared when the recorded root lands (#135 P2.1, P2.5); TECHNICAL's Demo seed and role-refusal text match the code (#135 P2.2).
2. AR3.1 is recorded as a known limit in design/TECHNICAL section 6, and the rest of #132 is done or closed with a line why.
3. #139, #140 and #143 are done or each closed with a line why; #109 P2.8 (duplicated `*_with_source` helpers) is consolidated if it stays small, and P2.7 (transcript panel design call) stays open.
4. Each fix that changes behaviour has a test that fails without it.
- Touches: `logic/src/` (runner, catalog, writes helpers), `ui-src/src/` and the rebuilt `ui/`, `design/TECHNICAL.md`, tests. No interface (`wit/`) changes.
- Constraints: `Fixes #135`, `Fixes #132`, `Fixes #139`, `Fixes #140`, `Fixes #143`; `#109` stays open for P2.7.

Digest: upkeep: a proposer-2 skip reads and clears like a proposer skip, AR3.1 is a known limit in TECHNICAL, and the S386/S414/S415 leftovers are done. Builder Claude, reviewer Codex: r1 0/1 approve (user-sim ACCEPTED, live page blocked locally as in R1.3; adversary not run: no boundaries). Polish #146. Merged --rebase 1e33f543 2026-12-07 ~04:05 UTC, about 1.4 h in flight.

### S476 deliberation upkeep: S417 and S343 follow-ups
Sketched 2026-12-12 by Deputy Scissors. Upkeep lane (size rule exempt). Builder Codex, reviewer Claude.
1. A regression test drives `tick` after a recorded root lands and checks that both proposer skip issues clear while a sorter issue remains (#146, polish; `logic/src/runner.rs:1312`).
2. The duplicated `*_with_source` helpers are consolidated where it stays small, with no behaviour change (#109 P2.8).
- Touches: `logic/src/runner.rs` and the module holding the `*_with_source` helpers, their tests. Interfaces: none.
- Constraints: #109 P2.7 (the transcript panel's feel) needs a design call and stays out. PR body `Fixes #146`, `Refs #109` with a comment naming P2.7 as open. No file S463 will touch beyond these.

Digest: upkeep: a tick with a recorded root clears both proposer skip issues and keeps a sorter issue, proven on the live tick (F-EXP-8; #146 closed, #109 P2.8 done, P2.7 open). Builder Codex, reviewer Claude: r1 1/3 changes, r2 0/2 approve (short round). Polish #155. In flight 2026-12-12 16:22Z to 17:45Z.

### S463 deliberation: a question round survives quitting watane (async-first M4)
Sketched 2026-12-12 by Deputy Paper. Main line: AF3 (rank 3), the next ready part of async-first. Builder Codex, reviewer Claude. Initiative part: async-first / M4 (below, with its contracts verbatim). spec-check not run on design/ at this sketch: the first task brings design/FUNCTIONAL.md and design/TECHNICAL.md to M4 before code, as system-one's S355 did for M1.
1. Bo opens a question, governs it with judge Jev and a role, closes the page and quits watane mid-round; when he opens watane again the round goes on from its last finished step, no finished step runs again, and the page shows how the round ended (the part's done-when: ST6's demo with the page closed and the app quit between steps).
2. The judge's answer arrives through C8-async (one awaited call, with a request key kept across the restart, so a resumed judge step does not spend budget twice) and each role turn through C5-async; nothing in deliberation polls for an answer, and timers remain only for exploration with the page closed.
3. A resumed role step's draft stays a draft until Bo confirms it on the page.
4. A failed judge or role step shows on the page in Bo's words, with which of not-allowed, refused, unavailable, failed or unreadable it was.
- Touches: `logic/src/` (runner, jobs, judge, proposer), `wit/`, the page, `design/`, the C8, C5 and C-wf contract tests and fakes deliberation consumes (never their providers' copies). Interfaces: `mods:deliberation` moves to `watane:host@0.2.0` and uses `watane:workflow@0.1.0` through `watane-durable`; C4 (`deliberation.wit`) stays additive for its callers.
- Constraints: builds on the realized providers: system-one's C8-async contract tests and scripted fake, agentic-harness's C5-async conformance suite, A6's done-when list for C-wf; the hold binds (no host streams, `https-stream`, host durable requests, or polling timers). Its last task runs the outcomes on the real providers (installed system-one, agentic-harness kernel and watane release with A6). Size: one whole capability, ~1,500+ lines with tests.
- Initiative part async-first / M4: done (S463 merged 49521b09); its done-when (ST6 on real providers, app quit between steps) holds on the scripted rc.10 rehearsal, the real-provider run is with the human (Waiting on the human).
- Done 2026-12-14 (PR #151, rebase, 49521b09; builder Codex then Claude (r0f, after two Codex executor failures), reviewer Codex, 1 round 0/0; user-sim ACCEPTED on the scripted rehearsal; adversary not run: no boundaries in config). Digest: Bo can quit watane mid-round and reopen: the round resumes from its last finished step, Jev's finished judgment is not repeated, a resumed draft waits for confirmation. Accepted risk: confirmation replay (#156). Parked twice (watane#751, attitudes#148); about 2.5 days in flight.

### S527: deliberation upkeep: confirmation is idempotent across a quit; S343 leftovers (#156 #109, then #155)
Upkeep lane (exempt from the size rule). Builder Codex, reviewer Claude. Sketched 2026-12-14 by Deputy Paper, without its own spec-check (upkeep: it closes S463's accepted limit and older leftovers as their issues state them).
1. A quit inside a draft's confirmation, then a retry, applies the draft's C1 changes once: no repeated replace or merge; a test kills the round between the changes and the marker (#156, core). TECHNICAL drops the limit line once it holds.
2. Each item of #109 holds as its issue states it ("I disagree that X because Y" attacks X; a claim highlights its lines; ...), or the PR says which it leaves and why (`Refs`).
3. #155: the live "no recorded root" step waits for its condition instead of a fixed 2 s.
- Touches: `logic/src/` (runner, confirmation; the #109 parsers), the page for #109, `design/TECHNICAL.md`, `scripts/`. No interface change.
- Protects: core (#156 #109), polish (#155).
- Done 2026-12-14 (PR #158, rebase, 8ff7f3ca; builder Codex, reviewer Claude, 2 rounds: r1 1/5, r2 0/6; adversary not run (no boundaries), user-sim ACCEPTED; about 1.5 h from PR to merge). Digest: a confirmation interrupted by a quit, at any point between its C1 writes and its marker, retries to the same result: each subject raised or retracted exactly once, the saved edge plan kept. Fixes #156 #155, Refs #109 (P2.7 panel design open); polish #161-#165.

### S531: deliberation upkeep: S527 follow-ups and S343's helper duplication (#161-#165, #109 P2.8)
Upkeep lane (exempt from the size rule). Builder Codex, reviewer Claude. Sketched 2026-12-14 by Deputy Rock, without its own spec-check (upkeep: it closes issues against TECHNICAL as written).
1. Raising a confirmed claim makes no no-op target call, and a claim with no saved plan gets its replacement edges directly (#164, #163); the has_receipt stated-only rule is pinned by a test (#162); TECHNICAL names the orphan-subject risk "S527 AR1.1" (#161) (polish).
2. A warm preview confirmation stays fast past ~30 spaces, or the PR measures it and says why it cannot, leaving #165 open (polish).
3. The duplicated `*_with_source` helpers are consolidated if it stays small, else the PR says why not (#109 P2.8; `Refs #109`: P2.7 needs a design call and F-TRN-1 waits for VISION step 5) (core).
- Touches: deliberation `logic/`, its tests, `design/TECHNICAL.md`. No WIT or C4 change.
- Protects: core (#109 P2.8), polish (rest). PR body: `Fixes` for each issue fully done.
- Done 2026-12-14 (PR #167, rebase; builder Codex, reviewer Claude, 1 round: r1 0/5; adversary not run (no boundaries), user-sim ACCEPTED; about 1 h from dispatch to merge). Digest: confirming a round draft makes no no-op target check and routes an absent replacement plan directly; the stated-only receipt rule is pinned; the warm-confirm slowdown is reproduced by a probe and stays open as #165 (cause looks like per-call C1 store cost, not deliberation state).

### S548: deliberation upkeep (#109, #168, #169, #165)
Upkeep lane. Sketched 2026-12-15 by Deputy Paper, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Core first: #109 (S343 leftovers: "I disagree that X because Y" attacks X; a claim highlights its lines), then #168 (pin that raise_confirmed_claim refuses a missing target before open::claim) and #169 (name the S316 proposer-pickup risk "S316 AR1.1" in TECHNICAL).
2. Then #165 (warm preview confirmation slows to ~900 ms after ~30 spaces) if a cheap cause shows; else say what was measured on the issue and leave it open.
- Touches: deliberation `logic/`, `ui-src/`, its tests, `design/TECHNICAL.md`. Interfaces: none changed. A write that must survive an awaited call to another mod commits before the await (watane host 6.6, `state.commit`).
- Protects: core (#109, #168), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part.
- Done 2026-12-15 (PR #173, rebase 21b6b06d; builder Codex, reviewer Claude, 2 rounds: r1 2/4, r2 0/0; adversary not run (no boundaries), user-sim ACCEPTED r1; about 2 h from dispatch to merge, CI gate 9 min). Digest: a person keeps imported transcript lines in view beside the map while opening their claims (collapsible import form, marked selected line, panel scrolls to the confirmation); confirming a draft refuses a missing target before allocating a claim, pinned through the real path; the S316 pickup limit is named in NOTES. #109 and #165 stay open; #174 filed (retracted target).

### S553: deliberation upkeep (#174, #109, #165)
Upkeep lane. Sketched 2026-12-15 by Deputy Rock, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Core first: #174. Confirming a draft whose target was retracted must be refused like one whose target was deleted (#168 names both: "retracted or deleted"); `checked_node` in `logic/src/writes.rs`. A failing test first.
2. Then #109 where cheap ("I disagree that X because Y" attacks X; a claim highlights its lines; the rough panel). #165 is a watch: measure a warm preview's confirmation after about 30 spaces; fix only if the cause is deliberation's own, else write what you measured on the issue.
- Touches: deliberation `logic/`, `ui-src/`, its tests. Interfaces: none changed.
- Protects: core (#174), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part.
- Done 2026-12-15 (PR #176, rebase d7900dcf; builder Codex, reviewer Claude, 1 round: r1 0/5; adversary not run (no boundaries), user-sim ACCEPTED). Fixes #174; Refs #109, #165 (measured 32 ms to 821 ms after 30 spaces, cause not attributed). Accepted AR1.1 (design/map/TECHNICAL.md, Not protected: a retried confirm after a quit with the target retracted between returns node_missing). Leftovers #177 (test strength), #178 (target no longer reaching a root), #179 (refused draft stays pending), #180 (flaky c4_contracts.py:550).

### S555: deliberation upkeep (#178, #179, #177, #180)
Upkeep lane. Sketched 2026-12-15 by Deputy Rock, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Core first: #178. Confirming a draft whose target is still raised but no longer reaches a root is refused like a retracted target (F-MAP-3: such a node is out of the map), and the map is unchanged. A failing live test first (the S553 review's user-sim holds one).
2. Then #179 (a draft whose confirm was refused can be dropped, or is marked, so Confirm is not offered again and again), #177 (tests that pin the real decision: pure `is_question_root` and `live_raise`, plus a live case in `scripts/c4_contracts.py`), #180 (read `raised` and `before` through the opinion lens).
- Touches: deliberation `logic/`, `ui-src/`, `scripts/c4_contracts.py`, its tests. Interfaces: an additive C4 call only if #179 needs one.
- Protects: core (#178), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part.
- Done 2026-12-15 (PR #182, rebase 2f0538f9; builder Codex, reviewer Claude, 1 round: r1 0/7; adversary not run (no boundaries), user-sim ACCEPTED). Fixes #178 #179 #177; #180 stays open (P1.1: two more reads race). Accepted AR1.1 (design/map/TECHNICAL.md Not protected: confirm and dismiss at once); P1.5 widened the S553 AR1.1 note. Leftovers #183, #184.

### S557: deliberation upkeep (#180, #183, #184)
Upkeep lane. Sketched 2026-12-15 by Deputy Rock, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Core first: #180. Every pair of `api.answer` reads in `scripts/c4_contracts.py` that compares values across a judge assessment reads through the opinion lens (the S555 review names `:517` and `:566`; check the rest), so CI no longer flakes on Jev's assessment landing between reads.
2. Then #183 (S555 polish P1.2-P1.7) and #184 (a target steered to expand piles up identical pending drafts) where cheap.
- Touches: deliberation `scripts/c4_contracts.py`, `logic/`, `ui-src/`, its tests. Interfaces: none changed.
- Protects: core (#180), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part.
- Done 2026-12-16 (PR #186, rebase 9430dc3e; builder Codex, reviewer Claude, 3 rounds: r1 1/5, r2 1/2, r3 0/0; adversary not run (no boundaries), user-sim ACCEPTED; ~1.4 h in flight). C4 contract reads go through the opinion lens, so CI no longer flakes on a judge assessment between reads; a steered target no longer piles up identical drafts; a sorter rerun after a step conflict asks again instead of replaying a stale verdict. Fixes #180 #184, Refs #183. Leftover #188 (stray sorter item per race). Flake #187 (run-demo 409) still open.

### S558: deliberation upkeep (#187, #188, #109, #183, #165)
Upkeep lane. Sketched 2026-12-16 by Deputy Paper, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Flake first: #187. The `api.run-demo` check in `scripts/c4_contracts.py` no longer fails with an HTTP 409 now and then; find why the call conflicts (a run still settling, a reused space) and fix the cause, not the retry count.
2. Core: #188 (a sorter rerun after a step conflict leaves no stray sorter item) and #109 (S343 leftovers: "I disagree that X because Y" attacks X; a claim highlights its lines; the rough panel), each as its issue states.
3. Then polish where cheap: what is left of #183 (S555 P1.2 to P1.7) and #165 (warm preview confirmation slows to ~900 ms after ~30 spaces).
- Touches: deliberation `scripts/c4_contracts.py`, `logic/`, `ui-src/`, its tests. Interfaces: none changed.
- Protects: flaky CI (#187), core (#188, #109), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part (comment the parts still open on the issue).
- Done 2026-12-16 (PR #190, rebase fbc4f9e1; builder Codex, reviewer Claude, 3 rounds + 1 CI answer: r1 1/6, r2 1/4, r3 0/2). Fixes #187 #109 #183; Refs #165, #188 (deferred by ruling A). A person who starts the offline demo while other questions are mid-round gets the demo, a typed refusal or a retryable state_conflict, never a raw 409. Accepted AR2.1. Leftovers #191 #192 #193. ~4 h in flight.

### S563: deliberation upkeep (#192, #191, #193)
Upkeep lane. Sketched 2026-12-16 by Deputy Scissors, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Core first: #192. `api.open` never surfaces a raw host 409: every exit of `finish_open` ends in the conflict-safe commit (design/map/TECHNICAL.md 4), shown by a live script in the form of `scripts/regress_S558_run_demo_never_raw_409.py`.
2. #191: one transcript import never exceeds the host's per-socket page-call limit; the issue's red page test passes.
3. #193 (S558 polish: the demo's state_conflict wording, the run-demo test tightening, r2 P2.1 to P2.4) where cheap.
- Touches: deliberation `logic/`, `ui-src/`, `scripts/`, their tests. Interfaces: none changed.
- Protects: core (#192, #191), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part (comment the parts still open on the issue).
- Done 2026-12-16 (PR #195, rebase 257b2832; builder Codex, reviewer Claude, 2 rounds: r1 2/6, r2 0/7; adversary not run (no boundaries); user-sim REJECTED r2 on two points that predate the slice (P2.1, R2.a), merged with R2.a accepted beside AR2.1). Digest: opening a question never shows a raw host 409, and switching questions no longer shows the previous question's map. Leftovers: #196; host panic upstream: watane#822.

### S567: deliberation upkeep: stale state after a question switch (#196, #193)
Upkeep lane. Sketched 2026-12-16 by Deputy Rock, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Core first (#196 P2.1, P2.2): after a person switches questions on the map, nothing of the previous question shows under the new one: a late Inspect does not open, the taken work item and the transcript selection are cleared. The S563 r2 review holds the red test for the late Inspect (it fails at 4a3912b).
2. Record R2.a (accepted) beside AR2.1 in `design/map/TECHNICAL.md` section 4, and R1.b's recovery (P2.6).
3. Then #196 P2.3 to P2.5 and P2.7 (watch only), and the rest of #193, where cheap.
- Touches: deliberation `ui-src/src/Map.tsx`, `ui-src/src/App.tsx` and their tests, `scripts/confirm_perf_probe.py`, `design/map/TECHNICAL.md`. Interfaces: none changed.
- Protects: core (#196 P2.1, P2.2), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part (comment the parts still open on the issue).
- Done 2026-12-16 (PR #198, rebase 6f81c4c6; builder Codex, reviewer Claude; 3 rounds: r1 2/9, r2 1/8 (deputy regrade), r3 0/7; adversary not run (boundaries empty); user-sim REJECTED r3 on the Govern form only, cut to #199; about 14 h in flight). Digest: after a person switches questions on the map, nothing of the previous question shows under the new one: no late Inspect, taken item, transcript selection or transcript draft, and late writes land on their own question. Refs #196, #193. Polish #200.

### S570: deliberation upkeep: the Govern form after a question switch (#199, #188, #200)
Upkeep lane. Sketched 2026-12-16 by Deputy Scissors, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Core first (#199): after a person switches questions, the Govern form's Roles, Judges and Muted show the new question's values, and Save governance never writes the previous question's lists to the new one (the user-sim's red test is in the S567 r3 review comment). As S567 outcome 1: nothing of the previous question shows under the new one.
2. #188: a sorter rerun after a step conflict leaves no stray sorter item.
3. Then #200 (P3.2 to P3.7), and what is left of #196 and #193, where cheap.
- Touches: deliberation `ui-src/src/App.tsx`, `ui-src/src/Map.tsx`, `ui-src/src/Demo.tsx` and their tests, the sorter step's code (#188), `design/map/TECHNICAL.md`. Interfaces: none changed.
- Protects: core (#199, #188), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part (comment the parts still open on the issue).
- Done 2026-12-16 (PR #202, rebase 4d4e45f7; builder Codex, reviewer Claude; 2 rounds: r1 1/5, r2 0/2; adversary not run (boundaries empty); user-sim REJECTED r2 on the predating budget only, cut to #204; about 2 h in flight). Digest: after a question switch the Govern form carries nothing of the previous question; it says what the defaults are and that it cannot read the saved lists, a filled box visibly replaces a list, and removing one needs a shown Clear tick. Fixes #199; Refs #200; #188 left under the S558 ruling. Accepted AL1.1 (#203) and the demo-prefill race. Polish #205.

### S583: several judges on one question, each in its own voice (initiative collective-stack, part P28)
Sketched 2026-12-18 (Deputy Scissors). Initiative part: collective-stack / P28, ready 2026-12-18 (ledger https://github.com/civic-tech-pioneer/watane-mods/blob/main/initiatives/collective-stack.md, story ST13, contract C1-JV; builds on attitudes P27, done in attitudes S582, #209, 668e1c6e). Fixes #96 (F-JDG-4). Builder Codex, reviewer Claude; the adversary runs on the caller-to-label mapping (one caller must not state under another's judge voice). Spec-check skipped: the survey read design/map/TECHNICAL.md 39-49 and ~434-450 and attitudes design/store/TECHNICAL.md 3, 5, 7 on origin/main; the first task brings TECHNICAL to C1-JV before code.
Story ST13, verbatim: "Alice's question has several judges, Jev and two outside agents; deliberation's page shows each judge's impression under its own voice, judge disagreement counts each judge once, and muting one judge hides only that one". Demo: deliberation's live-map page on a real install.
1. Alice's question has Jev and two outside callers as judges: the page shows each judge's impression under its own voice, and a later judge's impression stands beside an earlier one instead of replacing it.
2. Alice mutes one judge: only that judge's impressions leave her view; the others stay.
3. Judge disagreement (F-CRD-6) counts each judge voice once.
4. deliberation maps each caller identity to its own judge label and refuses a caller that tries to state under a label it does not own; a question with only Jev, and stored impressions from before this slice, keep reading as they do today.
- Touches: `logic/src/judge.rs`, `logic/src/writes.rs` (the outside impression path), `logic/src/read.rs` (judge reads and disagreement), the role declaration it needs, `wit/deps/attitudes/attitudes.wit` (vendor C1-JV from attitudes main), `ui-src/` (judge voices and mute), `design/map/TECHNICAL.md` (39-49, judges), `design/map/FUNCTIONAL.md` only if F-JDG-4's wording needs it, tests.
- Constraints: build on attitudes' real `relay-role-labelled` (attitudes main, 668e1c6e); no fake. The voice form and label grammar are attitudes' (design/store/TECHNICAL.md 3, 5): parse voices by that structure, never by position from the end. If the labelled relay needs a role or enable step that today's judges lack, settle it in the first task from attitudes' spec and say how in TECHNICAL; a needed C1 change goes back to the deputy, not into a workaround. Polish #203 may ride along if the Govern form needs to show judges anyway.
- Initiative part: collective-stack / P28: done 2026-12-18.
- Done 2026-12-18 (PR #207, rebase dabb1511; builder Codex, reviewer Claude; 3 rounds: r1 3/7, r2 1/6 (stalled by rule on node detail: CUT, transcript-only detail shows no impressions), r3 0/3; adversary HELD in r3 (BREACHED r1, r2), user-sim ACCEPTED; one CI fix (journey fixture); about 5 h in flight). Accepted AR1.1 (every outside caller in the question's judges can relay under the enabled judge roles), AR1.2 (Jev stops judging until Alice enables both roles), AR2.1 (legacy impressions muted only by their shared voice). Polish: #208, #209, #210. Fixes #96. Digest: a question can have several judges, Jev and outside agents, each shown in its own voice; muting one hides only that judge, claims and edges, and judge disagreement counts each judge once.

### S586: upkeep: the Govern form shows a question's saved governance and follows the selected question (#203, #204, and the open upkeep issues)
Sketched 2026-12-18 (Deputy Paper). Upkeep (the deliberation main line waits: #100 F-WLS-2 is not yet at its rank; no ready initiative part). Builder Codex, reviewer Claude; deputy compares (the Govern form and node detail have a design); no adversary (no security check changes; C4 grows only by an additive read).
1. Opening a question, by click, deep link or reload, fills the Govern form with that question's own budget (claims, rounds) and its saved roles, judges and muted voices; Save writes what the form shows, also after *Start offline preview* (#204, #203). C4 gains an additive read of a question's governance; nothing existing changes.
2. A sorter rerun after a step conflict reuses or retracts its earlier sorter item: no stray item stays on the worklist (#188).
3. Switching questions or tabs leaves no stale state or wiped alert; what stays accepted is written in design/map/TECHNICAL.md section 4 (#196).
4. Node detail says why a transcript-only claim shows no impressions, marks a raise from another question, and the Govern hint names the `role_missing` case (#208); S583's leftovers and the gate-time fold are done (#210, #209).
5. The polish issues #205, #200, #193 and #165 are done or answered on each issue.
- Touches: `logic/src/` (jobs, read, writes, judge), `wit/deliberation.wit` (additive C4 read), `ui-src/` (Govern form, node detail, App state), `design/map/TECHNICAL.md`, `tests/`, `scripts/` (c4_contracts.py).
- Fixes #203, #204, #205, #208, #209, #210. Refs #188, #193, #165, #196, #200.
- Done 2026-12-18 (PR #212, rebase 37365e0e; builder Codex, reviewer Claude; 3 rounds: r1 4/9, r2 4/9 (stalled, ruled), r3 0/5; adversary not run (no security check changes, C4 additive), user-sim REJECTED (1) graded AR3.1, accepted; about 7 h in flight). Digest: opening a question fills the Govern form with its own saved budget, roles, judges and muted voices; Save writes what the form shows, also across tabs, during a running round and after Start offline preview; a raise from another question is marked on the node. Follow-ups: #213 (AR3.1 record and fix), #214 (C4 check timing guard), #215 (polish).

### S589: deliberation upkeep: a stale tab never reverts a saved budget (#213, #214, #215)
Upkeep lane. Sketched 2026-12-18 by Deputy Rock, without a spec-check (upkeep: each item is its issue's own check). Builder Codex, reviewer Claude.
1. Core first (#213): Save governance never reverts a budget that another tab saved. Save sends `budget: null` when neither budget box was edited (`wit/deliberation.wit` already takes `option<budget>`), and Save stays disabled while a governance read is in flight. The two red tests named in the S586 r3 review (`regress_S586_failed_reread_save_keeps_other_tab_budget`, `regress_S586_save_waits_for_changed_reread`) pass. With the fix in, the limit is retired, not recorded; if any part is not fixed, record what remains in design/map/TECHNICAL.md section 4 as the issue words it.
2. #214: the live C4 check no longer depends on owner.access, owner.approve and govern finishing within the first step's 1 s (`api.govern` right after `api.open`, or an equal fix).
3. Then #215, and what is cheap of #200, #196, #193, #165.
- Touches: deliberation `ui-src/src/` (the Govern form and its tests), `scripts/c4_contracts.py`, `design/map/TECHNICAL.md`; the save path's Rust only where `budget: null` needs it. Interfaces: none changed (the WIT already takes an optional budget).
- Protects: core (#213), guard (#214), else polish.
- PR body: `Fixes #<n>` for each issue fixed, `Refs #<n>` for one fixed in part (comment the parts still open on the issue).
- Done 2026-12-19 (PR #217, rebase d6ab93f2; builder Codex, reviewer Claude; 1 round: r1 0/5 approve, then a doc-only answer merged without r2 as ruled; adversary not run (boundaries empty); user-sim ACCEPTED; about 1.5 h in flight). Digest: a stale tab's Save no longer reverts a budget another tab saved (no budget sent when neither box was edited; Save disabled while a governance read is in flight); the live C4 check sets roles before the first step. Fixes #213, #214; Refs #215. Accepted AR1.1 (one-box edit after a failed re-read can revert that half; design/map/TECHNICAL.md 4).

### S595: deliberation re-reads only the spaces that changed (initiative collective-stack, part P33)
Sketched 2026-12-19 (Deputy Scissors). Initiative part: collective-stack / P33, ready 2026-12-19 (ledger https://github.com/civic-tech-pioneer/watane-mods/blob/main/initiatives/collective-stack.md, story ST14, contract C1-SP; builds on P30, done 2026-12-19 in attitudes#212). Builder Codex, reviewer Claude; adversary on C1-SP use (the handler must never act on, store or emit anything about a space the caller may not read). Spec-check skipped: the decompose consults read this handler and its TECHNICAL section; the first task brings TECHNICAL to C1-SP before code.
Story ST14, verbatim: "Alice imports a 30-item backlog into triage on an app she has used for weeks (16 or more spaces with boards and imports), and it finishes about as fast as on a fresh app: work in her other spaces does not slow it". Demo (later, triage P29): triage's import page on a built-up preview.
Contract C1-SP, verbatim from the ledger: "C1 change, need level (attitudes designs it): a checked read tells the caller which of the spaces it may read changed since its last marker; never a space it may not read; an unknown or too-old marker answers \"re-read everything\". The bare `changed` event is unchanged." Contract tests: "owned by attitudes: a changed readable space is never omitted, also when writes coalesce; an unreadable space is never reported; an unknown or old marker answers re-read all". As built by S590 (attitudes#212, ed09c9d2): `api.changed-spaces: async func(marker: option<string>) -> result<change-set, string>`, `change-set { marker, spaces, reread-all }`, attitudes design/store/TECHNICAL.md 7 (:436-456).
Ledger part, verbatim: "deliberation scopes its handling of `changed` to the readable spaces that changed (C1-SP), with the same fallback; C4 unchanged"
1. On C1's `changed`, deliberation calls `changed-spaces` with its stored marker and re-reads only the spaces it names; on `reread-all` (or a failed read) it falls back to today's full walk. A write into one space in a home with 16+ other spaces costs deliberation's handler work in proportion to that one space (a slow test with a stated tolerance, beside the full-walk case).
2. Same answers with and without scoping: C4 answers and deliberation's `changed(space, question)` events (C4 unchanged) are the same as with the full walk, over a run of writes across several spaces, including coalesced writes and an unknown or old marker.
3. The marker is kept per capability in host state; a lost, malformed or old marker only costs one full walk, never a missed change.
4. deliberation runs attitudes' C1-SP contract tests against the real attitudes build, and its own C1 suite stays green.
- Touches: deliberation `logic/src/lib.rs` (`changed` handler, :393), the C1 contract test wiring, `design/map/TECHNICAL.md` (the event and Live sections, :381, :541).
- Leaves out: any change to C1, C1-SP or attitudes; the triage demo and regression (P29).
- Protects: core (no missed change after scoping).
- PR body: Refs the ST14 issue if any; on merge the deputy writes done on this part's line.
- Done 2026-12-19 (PR #219, rebase 47bb1a71; builder Codex, reviewer Claude; 3 rounds: r1 2/3, r2 3/2 (stalled, focused last round ruled), r3 0/0; adversary not run (boundaries empty), user-sim ACCEPTED r3 live; R1.1 -> #220, R2.1 recorded in map TECHNICAL 5 Live; follow-up #221 (open throughput under C1 change storms); about 6.5 h in flight). Digest: a write in one space no longer makes deliberation decode every other space: on C1's changed it re-reads only the spaces changed-spaces names (1 decode, 169 KB, instead of 30 decodes, 4.66 MB), with a full walk on any lost or old marker. P33 done.

### S630: what a person says on deliberation's page counts at once as theirs (Initiative part: dogfood-triage / D2)
Main line (story DT4). Sketched 2026-12-26 by Deputy Scissors. Builder Codex, reviewer Claude. The adversary runs: it changes which calls may speak as the person. No spec-check of its own: deliberation's consult read the owning sections.
Ledger: https://github.com/civic-tech-pioneer/watane-mods/blob/main/initiatives/dogfood-triage.md. Part D2, verbatim: "a stance, claim or edge the person gives on deliberation's own page counts at once as theirs (attitudes F-AGT-6, C-state); every other caller (a calling mod such as triage, roles, the extractor, toolset agents, timers) keeps its agent voice or drafts; the page can retract that stance; F-PAG-5 and F-USE-2 rewritten with the map TECHNICAL lines on page drafts. VISION unchanged: V6 covers what agents do in a person's name".
Builds on attitudes A4 (S626), merged: attitudes main c7d575e7, `api.state-as`, `api.retract-as`, `api.attributions`.
Story and demo: Merlijn opens a tested top item of his board on deliberation's page and gives his stance on the crux. The answer moves at once, and he never visits Attitudes.
Contract C-state (provider attitudes, built), verbatim: "In a local space, a mod approved to write a kind can state and retract attitudes of that kind as the participant's or as an agent's, as it says, and each counts at once. When it acts for another mod it can name that mod; the participant and every reader see both. The named mod is the caller's word, not checked. Agent statements made for different mods on one subject and kind stay current side by side. An approval given before this exists does not allow statements as the participant's until the participant, told what it means, allows that; what it allowed before still works. A shared space refuses direct statements by mods as today. Existing calls and compiled consumers are unchanged."

Outcomes:
1. On deliberation's page a person's stance on a node counts at once as theirs: the credence, the answer and the cruxes move with it, a newer stance replaces it, and "retract" on the page removes it, with no visit to Attitudes (F-PAG-5, F-STN-1).
2. A claim or an edge the person raises on the page is theirs at once, shown as raised by them and not in deliberation's agent voice; raising still gives no stance (F-PAG-5, F-STN-2).
3. Every other caller keeps what it has today: another mod, a toolset agent, a role, the extractor, an imported transcript and a timer state in their own agent voice or draft, also when they ask for the person's voice. A drafted stance still needs the person's confirmation (F-USE-2, F-ROL-2, F-TRN-3).
4. When attitudes returns `self_state_not_granted`, the page stores nothing, keeps what the person entered, and says "Deliberation can't state as you yet. Allow it on Attitudes, then try again." with the link; it is never turned into a draft. Page drafts made before this slice stay pending and can still be confirmed or dropped (F-PAG-5).
5. A question, map and stance made by the current release read the same after the update, and nodes the page raised before keep the raiser they had. Tested from a store written by origin/main's code (F-PAG-7, F-MAP-5).
6. F-PAG-5 and F-USE-2 say this: what a person gives on deliberation's own page is theirs at once; nothing any other caller gives becomes a person's stance without their confirmation. TECHNICAL 4 and 5 and design/TECHNICAL.md say what the code does, with a Not protected line: attitudes takes deliberation's word that the person acted on its page (F-USE-2).

- Design (`deputy compares`; the page as built, its kit and tokens, no new layout). Who: a person who disagrees with a claim and wants the answer to take that in. The stance control stays; after it, the percentage reads as the person's own, with a quiet "Retract"; no text tells them to confirm. The pending mark and the link to Attitudes stay only on drafts that others made in their name. Works at 375 px and by keyboard.
- Touches: `logic/src/` (`writes.rs`, `catalog.rs`, `read.rs`, `lib.rs`), `wit/`, `ui-src/`, `ui/`, `tests/`, `scripts/`, `design/`, `check.sh`, `.github/workflows/factory-ci.yml` (watane pin 0.1.5-rc.10 to the published 0.2.0, Linux archive digest `4c96781a9c88bc3dfa56696dcef1fea3f3130f13dde118fee3573a761cbb9d68`).
- Constraints: C4 stays additive, so triage's compiled copy keeps working. Only the host's caller identity decides that a call came from the page, never an argument. Shared spaces stay as they are. Fakes only (no real Claude, Jev or key). Leaves out: a stance through another mod as the person, and any change in attitudes or triage.
- Done 2026-12-26 (PR #233, rebase 2cefda64; builder Codex, reviewer Claude; 4 rounds plus one deputy read; adversary HELD, user-sim ACCEPTED r4; gate 20 min of its 30, old-store regression about 4 min of it; about 10.5 h in flight). Leftovers #235, and #236 (the node detail closes after a stance), #234 (taking back an edge can hide a claim).
Digest: a stance, claim or argument given on deliberation's page counts at once as yours, and you can take it back there, also claims added before this update. D2 done.

### S631: after you act on a node, the page shows it there, and says when a claim leaves the map (upkeep: #236, #234, #235)
Upkeep lane (the first in deliberation since S589; three main-line slices since). Sketched 2026-12-26 by Deputy Scissors. Builder Codex, reviewer Claude. No spec-check (each item is its issue's own check). The adversary does not run: no write path, grant or caller rule changes.
Story: Merlijn answers a crux on the page (dogfood-triage DT4), sees his percentage and Retract right where he acted, and is never surprised by a claim that vanished.

Outcomes:
1. The node detail stays open on the same node through every refresh: after a stance, a retract or a raise made there, and after a change from elsewhere. It shows the new value, "Your stance counts now" and Retract in the detail itself, and keeps scroll, focus and a half-moved slider. It closes only when the person closes it, the question or space changes, or the node leaves the map (#236, F-PAG-4, F-PAG-5).
2. When a take-back removes other claims from the map, the page says so after the act, by name: which claims left, and that the person's own stances on them are kept. A claim that left can be reached again from that notice. Nothing new is asked before the act, and F-MAP-3 stays as it is (#234).
3. The points of #235, its deputy ruling included: steering, confirming and dismissing a round draft clear the note. The note shows once, where the person acted.

- Design (`deputy compares`; the page's existing panel, kit and tokens, no new layout). Who: a person answering cruxes, also on a phone. After "State your stance" in the detail: the detail stays, its own row reads the new percentage with a quiet Retract, and the note stands by the control that was used. After a take-back that empties more: one status line, "This also took <claim> off the map. Your stance on it is kept." with a link that opens the claim. More than two claims: the first two by name and a count. Works at 375 px and by keyboard.
- Touches: `ui-src/`, `ui/`, `check.sh`, `scripts/` (tests only), `design/map/FUNCTIONAL.md` (one requirement line for outcome 2) and `design/map/TECHNICAL.md`. Rust only if the page cannot learn which claims left from the calls it has.
- Constraints: C4 (`wit/`) unchanged. The gate job stays under 22 minutes and no test is skipped or weakened. Leaves out: a way to undo a take-back, and any change in attitudes or triage.
- Protects: core (the person sees what they said), else polish.
- PR body: `Fixes #236`, `Fixes #234`, `Fixes #235`; `Refs` with what is open for one fixed in part.
- Done 2026-12-27 (PR #238; builder Codex, reviewer Claude; 3 rounds; gate 19 to 25 min; about 5 h in flight). Fixes #234, #235, #236; leftovers in the S631 issue.
Digest: the detail of a claim stays open after you act in it and shows your new value there; a take-back names the other claims it took off the map.

### S651: deliberation works when installed from a publisher (for dogfood-triage / T13)
Main line, ahead of the rest: no published version of triage, rating, ranking or deliberation can write to Attitudes, so no published install can hold a board. A mod from a folder runs as `local/<slug>`, one from a publisher as `<publisher key>/<slug>`, and the mods write `local/<slug>` as a constant; attitudes refuses a kind its caller does not own (`kind_not_owned`). Sketched 2026-12-30 by Deputy Scissors. Builder Codex, reviewer Claude. The adversary runs. No spec-check of its own. Why this way, with the traps found: https://github.com/civic-tech-pioneer/ranking/blob/main/factory/decisions/D003-own-identity.md

Outcomes:
1. Every kind, voice, role, judge label and source deliberation owns carries its installed name, also in timers and background work, and in the cache of what it declared.
2. Under a publisher's name a person opens a question and takes a stance; a claim is raised; two judges answer, each under its own label; leaving one judge out changes the answer as it should; the map reloads the same (served).
3. The page shows, labels and sorts voices, sources and drafts the same under both names, with the name from deliberation's own logic.
4. The recorded demo runs under both names: only the fields that name the mod and its kinds are bound.
5. As `local/deliberation` nothing changes: a home made by the version before this slice opens and reads as before. Public ids of questions and claims keep their form.

- Rulings: the own name comes only from the host's `caller.self-identity`, read through one helper; when it fails the call refuses, it never falls back to `local/`. Who called (`caller.identity`) stays a separate question. Names under `local/<slug>` stay byte for byte as they are, so a home that runs the mod from a folder keeps reading its data. No stored record, id or approval is rewritten. Moving data from a `local/` install to a published one is not part of this.
- Served check: attitudes S648 builds a small runner that installs built mods as signed releases under a throwaway key, headless on Linux. When it is on attitudes' `main` or passes on `slice/S648`, use it for the outcome marked (served); otherwise land the unit tests, say so in the PR, and do not build a second runner.
- Known places: `CAPABILITY_IDENTITY` in `logic/src/lib.rs` 5 and its uses in demo, judge, open, proposer, read, runner and writes; `logic/src/answer.rs` 219, 265; `logic/src/open.rs` 80, 391; `ui-src/src/Map.tsx` 55, 82 to 111, 434; `ui-src/public/demo/`. Look for more. A check in the gate fails on a new `local/deliberation` outside tests and recordings.
- Touches: `logic/src/`, `wit/` (at most one added read), `ui-src/`, `ui/`, `tests/`, `design/map/TECHNICAL.md` (the pinned identity goes), `design/LOG.md`.
- Leaves out: other mods, publishing, a version bump.
- Done 2026-12-30 (PR #241, rebase 4143e6cf; builder Codex, reviewer Claude; 1 round: r1 0/7; about 4.4 hours in flight).
Digest: deliberation works when installed from a publisher; questions made as `local/deliberation` open as before.
