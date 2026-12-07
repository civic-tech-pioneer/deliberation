# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

### S415 deliberation: the other three catalog layers (euler, qe, mlp)
Sketched 2026-12-07 ~01:50 UTC by Deputy Rock. Builder Codex, reviewer Claude. Why: it finishes order-of-work step 4 (design/VISION.md:102-103) and closes #112; the S352 ruling cut these three "until pinned", and they are pinned in the prototype: computenet `demo/agora/src/main/kotlin/civictech/agora/semantics/Catalog.kt:153-181` (`EulerBased` 1 − (1 − b²)/(1 + b·e^E); `QuadraticEnergy` b − b·h(−E) + (1 − b)·h(E), h(x) = max(0,x)²/(1 + max(0,x)²); `MlpBased` σ(lg b + Σ supports − Σ attacks); E = Σ supports − Σ attacks as that file's `net`). Smaller than the size rule: it closes the step, and step 5 waits on attitudes' shared spaces (cross-project), so this is the main line's only ready work.
1. A reader opens a question's research view and sees `euler`, `qe` and `mlp` beside the five built layers, each with a credence per node; the spread covers all eight; the consensus stays over `wlo`, `jnb`, `woe` (S352 ruling) (F-CRD-7).
2. A calling mod asks `answer` with `semantics` set to each new layer and gets that layer's number, and `research` gives each node's value per layer; a cycle returns `semantics_unavailable` (TECHNICAL.md 2) and a base outside the range is clamped, never NaN (F-CRD-1, F-CRD-4, F-CRD-7).
3. A hand-computed fixture per layer (support, attack, an attacked edge, a cycle) matches the prototype's formulas, and each fails under a mutation of its formula.
- Touches: `logic/` (the catalog), `ui-src/` (the research view's layer list only), `ui/` rebuilt, tests; `design/TECHNICAL.md` 4 "Catalog" (pin the three formulas, citing the prototype file), `design/FUNCTIONAL.md` (drop "`euler`, `qe` and `mlp` await pinned formulas (issue #112)").
- Interfaces: none change; `semantics` already takes a layer name. An edge's strength per layer is that same layer applied to the edge, as for the other layers.
- Constraints: no other new semantics; consensus members unchanged; copy each formula exactly (euler is not a log-odds form). May fix upkeep #139 and #140 on the way. `Fixes #112`. No Mac outcome.

## Done

## Deputy decisions
- 2026-12-07 (Deputy Scissors, rung 1) S414 r1 P1.2: the code follows F-DEL-6 "up to three readings", so one reading is accepted (the sketch had said two or three); no spec change. Duplicate readings and positions are refused with `duplicate_readings`. undo: cheap (a count check).
- 2026-12-06 (Deputy Scissors, rung 1) S414 interface: readings enter C4 additively (a new call or option beside `open`, the build team picks), never by changing `open`'s signature, so the calling mods of watane-mods keep working. Clauses: F-DEL-6, TECHNICAL Not designed yet. undo: cheap until a caller uses it.
- 2026-12-05 (Deputy Scissors) S392 r2: accepted AR-S392.1 (a role-refused preview can add a paused question in a space whose only live attitudes come from another capability; fix is attitudes C1 replay ordering), merged with 7 polish left to #135. undo: #135.
- 2026-12-05 (Deputy Rock, rung 1) S386 scope: F-PAG-6 is the typed live demo as FUNCTIONAL says; the recorded run-demo is the offline preview (TECHNICAL "Demo seed", S309/S316 claims restated). Sketched on a Sonnet survey, no Codex spec-check confirm. undo: cheap (page and docs; no interface).
- Readings (decided by the sync session 2026-12-04 ~17:45 CET, open to the human's veto): option (a). Add an F-DEL rule that a question can be opened with up to 3 readings (interpretations of the question), each a root like a position. The vision already names readings, so this is no vision change and not a question for the human. It goes into FUNCTIONAL through spec-change before the step 4 follow-up is sketched. Written 2026-12-07 by Deputy Paper as F-DEL-6 (F-DEL-2, F-MAP-1, F-MAP-5 and terms follow; TECHNICAL Not designed yet holds the interface); spec-check of that diff not yet run.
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

- 2026-12-05 12:10 UTC (Deputy Rock): real-Jev probe part 2 PASS on the human's app: deliberation opened "Should our town keep the public library open on Sundays?" (two positions), governed with judge jev and no roles; two raised claims were judged by Jev (claims 19% and 14%, edges 85% and 88%), labelled "judge (Jev) for you" / "Jev judged for a participant", basis assessment, and the answer moved (Yes 20% to 23.1%). Part 1 (System One playground) passed earlier. Ledger: watane-mods#30. Seen: the Claim field keeps its text after Raise claim.

## Waiting on the human


## Friction

## Suite time
