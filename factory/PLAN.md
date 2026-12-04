# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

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

## Done

## Deputy decisions

- 2026-12-03 (Deputy Rock, S316 r1): accepted risk AR1.1: no waiting state when the proposer is enabled after the question opened (the off line stays ~40 s until pickup); needs a pending-role state in C4 `api.map`. Recorded in design/TECHNICAL.md known limits beside AR4.1. undo: that interface slice.

- 2026-12-03 (Deputy Rock, rung 1) S309.3: AR4.1 accepted as a known limit: the page stores every raise in the capability voice (logic/src/writes.rs:9), so the person's own page raise reads as raised by Deliberation, never "you"; a participant marker in C1 provenance would change it. Record in design/TECHNICAL known limits after the report.

- D-S309b (rung 1; Deputy Rock 2026-12-03 06:38): S309 BLOCKED 5b9ad2df. Clearing a stance confirmed in Attitudes needs a C1 participant-authenticated clear, which does not exist (C1 refuses a capability acting as self). A: outcome 3 is narrowed. The page clears drafts and retracts what deliberation may act on, and a confirmed stance is cleared through a labelled link to Attitudes. This is recorded as a known limit in TECHNICAL, and #27 stays open for the rest. Clause: attitudes TECHNICAL 7 (owner calls are page-only). undo: a later slice once C1 gains the clear.
- D-S309 (Door C, by precedent of ranking D001, rung 2 concluded 2026-12-02; Deputy Rock 2026-12-03 06:25): S309 BLOCKED (8a0cb3f1) on the one-click demo. Answer A: add `api.run-demo(space)` to `wit/deliberation.wit`, through C1 `api.replay` with deliberation's own role into an empty demo space, as ranking and rating do. C1 is unchanged; first-use grants stay a known limit. undo: drop the call and go back to the attitudes-page handoff.
- D-POS 2026-12-02 (Deputy Rock, rung 1; for veto): a position is a root claim of its own question: its key includes the question, so "Yes" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5. Clauses: F-DEL-1 (a deliberation has its positions), the S269 r2 user-sim (a new Yes/No question answered from another question's map); F-MAP-1 read literally made positions shared. Undo: drop the question from the position key.

- 2026-12-02 S269 BLOCKED (C1 gaps): build the interim on C1 as on main: page stances are drafts confirmed on the attitudes page (the human's interim, rating Human answers 2026-12-01); the judge's impression in deliberation's own capability voice with the judge in provenance (one judge voice per capability, a known limit until C1 offers a checked role completion; demand routed to attitudes); open on a typed question or an approved-kind subject; claim id per F-MAP-1 with an in-crate SHA-256, NFC a known limit.

- 2026-12-02 S269 C4 (`deliberation.wit`, public, Door C): the narrow interface (A) for step 1; `govern` takes `roles`, `judges`, `muted` lists so later steps add without a version bump; inspect shows current entries only (history: attitudes#29); `impression`, `take`, `import` join in their steps.

## Human answers

## Waiting on the human

## Friction

## Suite time
