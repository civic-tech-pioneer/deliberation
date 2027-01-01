# Design change log

## 2026-12-30: deliberation 0.2.1 release text

If you installed Deliberation from a publisher, “Kind not owned.” stopped it making a question or map; now it can.
Update Attitudes first, then update Deliberation. This version does not start with Attitudes 0.2.0.
Your existing questions, maps, statements, drafts, approvals, and enabled roles remain after updating.
You can state a stance directly on Deliberation's page and see it counted immediately outside shared spaces; in a shared space, it waits for confirmation in Attitudes.
For each space you approved before this update, choose “Let it state as you” once in Attitudes. Until then, the page refuses your stances and new claims or edges there, and saves nothing.
Existing agent statements and drafts still work without that choice.
A draft from before the update still waits in Attitudes. If you confirm it after stating a newer stance on the same claim, it replaces that stance; drop a draft that is out of date.
The page also keeps a note when a claim disappears or is acted on.

For mod makers: C4 adds `api.identity`; all published 0.2.0 C4 calls and types remain available.
The C1 import is now attitudes 0.2.1; the agent and system-one imports retain their versions.

## 2026-12-14: fresh template review, round 1 fixed

- VISION: goals V2, V3, V4, V5, V7, V9 reworded to name a kind of person (proposed); Why loses the sentences that said how the page works and "proved in ComputeNet's demos"; Later names needs, not foundation parts. No Trade-offs: the human stated none. No Priorities: every outcome of the old order of work is built; what waits is under Later.
- charters: map's statement shortened to one claim; VB9, VB10 and VB12 name their owner (the project, map).
- index FUNCTIONAL gains Scenarios (the journeys mapped to requirements of both capabilities, inferred); index TECHNICAL gains 11 Shared, 12 Security and 13 Test plan (from AGENTS.md and TECHNICAL 4 and 5; inferred); credence FUNCTIONAL defines semantics, consensus and spread (inferred from TECHNICAL 2).

## 2026-12-14: VISION and capability charters follow the template (proposal)

Proposed for Merlijn's approval; nothing here is decided until they answer.

- VISION rewritten from the project template: a statement paragraph (new, proposed); Why keeps its words without paths, layer names or ComputeNet file names; Goals V1 to V9 keep their words, except V6 without its requirement id and V9 reworded (proposed); Non-goals get ids VB1 to VB7, words kept (VB3 without "as in ComputeNet"); Success (new, proposed, from the journeys); Later holds order-of-work steps 5 and 6 (words kept, "foundation stage" dropped).
- moved out of VISION: the intro paragraph (paths and status) dropped; "Judges" (already F-JDG-2 to F-JDG-4); "Sources" to NOTES.md; "Order of work" steps 1 to 4 to NOTES.md (built).
- proposed charters: map (VB8 to VB10) and credence (VB11, VB12).

## 2026-12-14: split into capabilities (map, credence)

Form only: every requirement, scenario and section moved whole, with its id and its number.

- split: deliberation into credence (FUNCTIONAL 2.4; TECHNICAL 2, 3) and map (FUNCTIONAL 2.1 to 2.3, 2.5 to 2.9 and Later; TECHNICAL 1, 4 to 8, Decisions, Not designed yet). The index keeps the terms both use and the journeys, and adds TECHNICAL 9 (constraints) and 10 (the map of capabilities).
- split check, credence: cohesion, one line covers it ("computes, under a lens, each node's credence, the answer, the catalog, value of information, cruxes and sway"); coupling, the rest reaches it only through those results of a map under a lens, and it reads only the map it is given; code, `credence.rs`, `catalog.rs`, `answer.rs` and `crux.rs`, which can move to `logic/src/credence/` without splitting another module; complexity, a new semantics or a change to value of information is built and validated from its two documents and the index.
- split check, the rest: one line covers it ("runs a deliberation: questions, the map, stances and judges, exploration, transcripts, the worklist, and the interface and page that offer it"), and it is the remaining code whole (`runner.rs` and `read.rs` stay in it), so it is one sibling capability, map. Inside it, no further split: transcripts, rounds and the interface share `runner.rs`, `read.rs` and `writes.rs` (code test fails).
- each capability's FUNCTIONAL gains an Offer and a Scenarios table drawn from the index's journeys (inferred: review them).

## 2026-12-14: goal ids D1 to D9 renamed V1 to V9

Merlijn decided (rollout playbook, "Answers to method questions"): goal ids that are not V-shaped are renamed to `V<n>`, keeping each number, so spec-lint can check that every goal is served. No other repository cites them.

- V1 was D1
- V2 was D2
- V3 was D3
- V4 was D4
- V5 was D5
- V6 was D6
- V7 was D7
- V8 was D8
- V9 was D9

## 2026-12-14: history out of the contracts

Form only: each rule stays, said as what holds today; its story moved to `NOTES.md`.
- TECHNICAL: slice ids, ruling ids and dates removed from the rules; each known limit is stated as a rule of today, and its old id is listed in `NOTES.md` with where it now sits. The accepted risks became rows of a new `## Decisions` table. "S331 adds, compatibly" and the like became plain headings of the interface. "Readings as roots" got the next free section number, 8.
- TECHNICAL 4: the sorter runs on its own profile; saturation per side and the 0.8 re-ask moved to `## Not designed yet`, as they were not built.
- FUNCTIONAL: F-CRD-7 lost "From step 4" (built); F-WLS-2 ("From step 5") moved to `## 4. Later`; F-TRN-1's "(step 5)" became "(Later)".
- records moved to NOTES.md: the old known-limit and accepted-risk ids, where each interface call came from, the order of work as built.

## 2026-12-14: adopted by spec-adopt

The human (Merlijn, in the project thread): "I would rather have it done consistently. So, It's fine to try it as a pilot, but then we immediately need to test it, and if it's successful, we should implement it across everything."

Form only, no meaning changed:
- `[spec] levels` and `records` in `factory/config.toml`, replacing the `spec` list.
- Each FUNCTIONAL area serves its goals (D1 to D9, inferred from the area's text: review them). spec-lint reads only `V<n>` goal ids, so it cannot see these lines (M3) nor check that each goal is served (M5); the goal ids stay as they are, since ids are never renamed.
- Each TECHNICAL section has a `Realises:` line (inferred from its text); `## Not designed yet` added.
- Requirement ids of attitudes are written as attitudes `F-AGT-2`, so they are not read as this project's ids.

## 2026-12-07: readings as roots (F-DEL-6)

Decided by the sync session (2026-12-04 ~17:45 CET), recorded under Deputy decisions in factory/PLAN.md, open to the human's veto: "option (a). Add an F-DEL rule that a question can be opened with up to 3 readings (interpretations of the question), each a root like a position. The vision already names readings, so this is no vision change." Written by Deputy Paper.

- F-DEL-6 (new, said): a deliberation can be opened with up to three readings instead of positions, each a root claim belonging to its question. "A deliberation has positions or readings, not both" is inferred from TECHNICAL's `setup` framing (`none`, `readings`, `positions`) and the calibration's "3 readings or 5 positions".
- F-DEL-2, F-MAP-1, F-MAP-5 (changed, inferred from "a root like a position"): readings are scoped to their question as positions are.
- Terms: `root` names readings; new term `reading`, kept apart from TECHNICAL 5's semantics readings.
- TECHNICAL: Not designed yet gains the readings interface (C2); no design here.

## 2026-12-30: S651 installed identity

Deliberation takes its own namespace from the host's `caller.self-identity`,
following ranking's D003 decision. The page asks C4 `identity`; callers still
come from `caller.identity`. Declaration cache entries include the scoped
kind names, so they refresh if the installation name changes. Local names and
public IDs keep their previous bytes; no stored record is rewritten.

## 2026-12-03: D-S309 confirmed stance clearing scope

Deputy answer: "option A. Keep C1 unchanged."

Deputy: "A stance already confirmed in Attitudes is cleared through a visible action next to it, labelled so it is true about what happens (for example \"Clear in Attitudes\"), which opens Attitudes on that attitude."

- TECHNICAL 5 records known limit S309.2: deliberation cannot clear C1 `self` stances.
- Attitudes has no current-stance action or direct link today; the page names its link "Open Attitudes" so it does not promise a clear. Issue #27 remains open.

## 2026-12-03: D-S309 capability-owned demo replay

Deputy answer to BLOCKED S309: "option A. Add api.run-demo(space) to wit/deliberation.wit, implemented through C1 api.replay with deliberation's own enabled, declared role, into a demo space that holds no live attitude."

Deputy: "First-use grants and roles stay a known limit."

- TECHNICAL 5 adds `run-demo` (D-S309, said), realising F-PAG-6 and F-SHW-1.
- TECHNICAL 6 replaces the owner-page cassette handoff with capability replay.
- Known limit S309.1 records first-use grants and role enablement in Attitudes.

## 2026-12-05: S386 typed live demo and offline preview

F-PAG-6 is the viewer's typed question explored live in `demo` with proposer roles and Jev. `run-demo` is the recorded offline preview, defaulting to `demo-preview`; its earlier F-PAG-6 claim above is historical. A refused preview remains paused and starts no live work while the viewer enables grants and roles.

## 2026-12-02: record judge retry and event limits

S277 issue #13 records the accepted S269 review risks in TECHNICAL 5–6: capped judge rows are not retried on a later grant, and `changed` handlers do not inspect `from` or `interface`.

## 2026-12-02: positions belong to their question

Deputy D-POS: "a position is a root claim of its own question: its key includes the question, so \"Yes\" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5."

- F-DEL-2 clarified (must, said)
- F-MAP-1 clarified for positions (must, inferred)
- F-MAP-5 clarified for positions (must, said)
- TECHNICAL 1 and 4 updated with the question-scoped key and no-migration decision.
