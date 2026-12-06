# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

### S414 deliberation: open a question with readings (order of work step 4 follow-up; main line)
Story: Alice is not sure what a question means, so she opens it with two or three readings instead of positions, and sees the answer for each reading.
1. On the page, Alice opens a typed question with two or three readings; the map shows each reading as a root, and the answer shows a credence per reading (F-DEL-6, F-PAG-2).
2. A calling mod opens a deliberation with readings through C4; the same reading text under another question is a different node, while an ordinary claim raised under both stays one (F-DEL-6, F-MAP-1, F-MAP-5).
3. Opening with both positions and readings, or with more than three readings, is refused with a named error; opening with neither keeps the question as the one root, and opening with positions works as before (F-DEL-6, F-DEL-2, F-DEL-1).
4. A reading root takes stances, arguments, cruxes, sway and the research view like a position root, so exploration runs on a readings deliberation unchanged (F-DEL-6).
Touches: wit/deliberation.wit (C4, public), logic/, ui-src/ and ui/, tests/, design/TECHNICAL.md.
Interface: C4 gains readings at open, additively (Deputy decisions, S414): `open` keeps its signature, so no caller breaks. `deliberation.setup` already carries framing `readings`.
Constraints: TECHNICAL 5 uses a bare "readings" for semantics values (spec-check J6 drift on a1add55): the build renames those to "semantics readings" when it writes the readings design into TECHNICAL, and moves "Readings as roots" out of Not designed yet. No new semantics, no change to the catalog. Builder Codex (rule 3), reviewer Claude. spec-check a1add55: 0 critical, 0 high, 1 medium (that J6), 6 pairs.

## Done

## Deputy decisions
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
