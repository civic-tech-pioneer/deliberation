# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

### S320 deliberation upkeep: every design/FUNCTIONAL id pinned or reported, Crux badge and edge wording (upkeep lane)
Sketched 2026-12-03 13:05 UTC by Deputy Rock. Upkeep slice (exempt from the size rule). Builder Codex (rule 3 would pick Claude; overridden: Claude weekly usage at 94% until 00:00 UTC), reviewer Claude. Issues: #84 (core), #85 (polish).
1. #84: each id #84 lists is named by a test beside the assertion that checks it (F-CRD-7, F-CRD-8, F-DEL-4, F-DEL-5, F-EXP-3 to 7, F-EXP-9, F-JDG-1, F-JDG-4, F-MAP-3, F-MAP-4, F-PAG-4, F-PAG-5, F-ROL-1, F-SHW-D4 to D7, F-STN-1, F-STN-3, F-TRN-1 to 6, F-USE-1, F-USE-4, F-WLS-1, F-WLS-2, and the claimed F-CRD-5, F-EXP-1, F-PAG-6); each one with no behaviour behind it is listed in the PR body with why, not built (the deputy places it). The partial pins S316 left (F-CRD-1, F-CRD-4, F-EXP-8, F-MAP-5, F-ROL-2, F-JDG-3, F-SHW-D2) are tightened or listed the same way. Fixes #84.
2. #85: at 375 px the Crux badge reads "Crux" on one line; an argument line in the node detail names its link once (no "X supports R via X supports R"); an edge-on-edge target reads as the link it disputes, not as its source claim. Fixes #85.
- Touches: tests/, scripts/c4_contracts.py, logic/ tests, ui-src/ (Map.tsx, tests), ui/ (rebuilt). Interfaces: none change.
- Leaves out: #72 and #25 to #34 (parity, needs FUNCTIONAL rules or their own slice).
- `deputy compares` a leaf card and the node detail at 375 and 1280 against the S316 shots.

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
