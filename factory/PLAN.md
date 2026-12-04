# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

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

## Done

## Deputy decisions
- S352 BLOCKED ruling (Rock, 2026-12-04, rung 1, option A narrowed): build `wlo`, `jnb`, `woe`, `glo` exactly as computenet `demo/deliberate/doc/claim-reuse/layers.py` (its `Semantics.kt` defaults) and SPEC.md CRED-04, and write them into TECHNICAL 4 "Catalog". Base b clamped to [0.01, 0.99]; each argument is a (strength s, source credence c) pair; ‖·‖ is the p-norm with p 2; σ logistic, lg logit. `wlo` = σ(lg b + 2.4·(‖g(S)‖ − ‖g(A)‖)), g = clamp(s·c, 0, 1)^1.3. `jnb` = σ(lg b + ‖e(S)‖ − ‖e(A)‖), e = ln(c·LR + (1 − c)), LR = ((1 + s′)/(1 − s′))^0.7, s′ = clamp(s, 0, 0.8). `woe` = σ(lg b + 1.2·(‖w(S)‖ − ‖w(A)‖)), w = −ln(1 − clamp(s·c, 0, 0.7)). `glo` = σ(lg b + ‖h(S)‖ − ‖h(A)‖), h = 2·atanh(min(s·u(c), 0.999)), u(c) = max(0, 2·σ(5·lg c) − 1). An edge's strength per layer is that same layer applied to the edge (its own stance as base, edges targeting it as arguments), as DF-QuAD already treats undercutters; c is the source's credence in the same layer. Consensus: σ(mean of lg clamp(cᵢ, 0.001, 0.999) over `wlo`, `jnb`, `woe`); spread [min, max] over the layers built. `euler`, `qe`, `mlp` cut to https://github.com/civic-tech-pioneer/deliberation/issues/112. Undo: add the three layers when pinned.

- 2026-12-03 (Deputy Rock, S316 r1): accepted risk AR1.1: no waiting state when the proposer is enabled after the question opened (the off line stays ~40 s until pickup); needs a pending-role state in C4 `api.map`. Recorded in design/TECHNICAL.md known limits beside AR4.1. undo: that interface slice.

- 2026-12-03 (Deputy Rock, rung 1) S309.3: AR4.1 accepted as a known limit: the page stores every raise in the capability voice (logic/src/writes.rs:9), so the person's own page raise reads as raised by Deliberation, never "you"; a participant marker in C1 provenance would change it. Record in design/TECHNICAL known limits after the report.

- D-S309b (rung 1; Deputy Rock 2026-12-03 06:38): S309 BLOCKED 5b9ad2df. Clearing a stance confirmed in Attitudes needs a C1 participant-authenticated clear, which does not exist (C1 refuses a capability acting as self). A: outcome 3 is narrowed. The page clears drafts and retracts what deliberation may act on, and a confirmed stance is cleared through a labelled link to Attitudes. This is recorded as a known limit in TECHNICAL, and #27 stays open for the rest. Clause: attitudes TECHNICAL 7 (owner calls are page-only). undo: a later slice once C1 gains the clear.
- D-S309 (Door C, by precedent of ranking D001, rung 2 concluded 2026-12-02; Deputy Rock 2026-12-03 06:25): S309 BLOCKED (8a0cb3f1) on the one-click demo. Answer A: add `api.run-demo(space)` to `wit/deliberation.wit`, through C1 `api.replay` with deliberation's own role into an empty demo space, as ranking and rating do. C1 is unchanged; first-use grants stay a known limit. undo: drop the call and go back to the attitudes-page handoff.
- D-POS 2026-12-02 (Deputy Rock, rung 1; for veto): a position is a root claim of its own question: its key includes the question, so "Yes" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5. Clauses: F-DEL-1 (a deliberation has its positions), the S269 r2 user-sim (a new Yes/No question answered from another question's map); F-MAP-1 read literally made positions shared. Undo: drop the question from the position key.

- 2026-12-02 S269 BLOCKED (C1 gaps): build the interim on C1 as on main: page stances are drafts confirmed on the attitudes page (the human's interim, rating Human answers 2026-12-01); the judge's impression in deliberation's own capability voice with the judge in provenance (one judge voice per capability, a known limit until C1 offers a checked role completion; demand routed to attitudes); open on a typed question or an approved-kind subject; claim id per F-MAP-1 with an in-crate SHA-256, NFC a known limit.

- 2026-12-02 S269 C4 (`deliberation.wit`, public, Door C): the narrow interface (A) for step 1; `govern` takes `roles`, `judges`, `muted` lists so later steps add without a version bump; inspect shows current entries only (history: attitudes#29); `impression`, `take`, `import` join in their steps.

- S360 voice ruling (Paper, 2026-12-04, rung 1): an outside caller's impression is written in deliberation's capability voice with the caller in provenance, as every write is (logic/src/writes.rs:9). Muting one outside caller apart from the capability's other agent writes needs a per-caller voice: a known limit with F-JDG-4, not built in S360.

## Human answers

## Waiting on the human

- Ahead (needed by the step 4 follow-up, ~after S352): VISION step 4 names "readings and positions as roots" and TECHNICAL lists a `readings` framing (3 readings), but FUNCTIONAL has no requirement saying what a reading is or how a person sets one. Options: (a) add an F-DEL rule: a question can be opened with up to 3 readings (interpretations of the question), each a root like a position; (b) drop `readings` from TECHNICAL and the vision step. Recommendation: (a), since the vision names it.

## Friction

## Suite time
