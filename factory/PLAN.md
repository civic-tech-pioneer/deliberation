# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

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
