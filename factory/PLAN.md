# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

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

## Human answers

## Waiting on the human

- Ahead (needed by the step 4 follow-up, ~after S352): VISION step 4 names "readings and positions as roots" and TECHNICAL lists a `readings` framing (3 readings), but FUNCTIONAL has no requirement saying what a reading is or how a person sets one. Options: (a) add an F-DEL rule: a question can be opened with up to 3 readings (interpretations of the question), each a root like a position; (b) drop `readings` from TECHNICAL and the vision step. Recommendation: (a), since the vision names it.

## Friction

## Suite time
