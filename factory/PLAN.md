# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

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
