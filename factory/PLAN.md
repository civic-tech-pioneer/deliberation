# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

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
