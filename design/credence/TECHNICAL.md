# Deliberation credence: technical specification

How credence realises its FUNCTIONAL: the aggregates `deliberation.credence-dfquad-1`,
`deliberation.answer-1`, the semantics catalog, value of information, cruxes and sway, as pure
functions of a map under a lens. It holds sections 2 and 3 of deliberation's numbering; the map
capability calls it from its interface (TECHNICAL 5), exploration and worklist (TECHNICAL 4).

## 2. Credence

Realises: F-CRD-*

`deliberation.credence-dfquad-1`, per node under a lens: `base(n) =
clamp(weighted mean of counted stances and impressions / 1000, 0.01, 0.99)`,
or 0.5 with none. The lens is the foundation's (`voices`, `basis`, weights,
dropped authors): `voices: people` counts `self`, `agents` counts agent
voices, `both` all; `basis: opinion` counts opinions, `assessment` counts
assessments (every impression, and stances marked so), `both` all; muted
voices and dropped authors, judges among them, never count. Each argument
`a` of `n` gives `energy = credence(a) × credence(source(a))`.

**DF-QuAD** (Rago, Toni, Aurisicchio, Baroni 2016, weighted edges):
`F(xs) = 1 − ∏(1 − xᵢ)`; `ea = F(attacks)`, `es = F(supports)`; if `es ≥ ea`
then `base + (1 − base)(es − ea)`, else `base − base(ea − es)`. Monotone,
order-free, continuous at a tie, in [0, 1]; with the base clamped a single
cycle contracts. ComputeNet's exit test (100 seeds, edge-on-edge, cycles,
removals, incremental = batch) holds for it alone, hence the default.

**Solving.** Jacobi passes from every node at its base, arguments in id
order, until the largest change is below 1e-9 or 1000 passes; a node still
moving is not settled (F-CRD-4). Same inputs, order and version give the
same wasm f64 digits on every home (attitudes `F-AGG-1`). `deliberation.answer-1` gives
each root's credence in per-mille, rounded half to even, with lens,
semantics and settled; callers read it through `answer` (F-CRD-8).

**Judge against arguments** (F-CRD-6): for the Jev judge J and root r,
the root's credence under the reader's lens with J's impressions taken out
of every base, against J's impression of r; opposite sides of one half are
flagged.

**Catalog** (CRED-04, CRED-05): seven additional layers on the
same base b, clamped to [0.01, 0.99]. Each argument has strength s (the
credence of its edge node in this layer) and source credence c (in this
layer). Let ‖·‖ be the 2-norm, σ the logistic function and lg the logit.
For each layer, support and attack contributions form vectors S and A:

- `wlo` = σ(lg b + 2.4·(‖g(S)‖ − ‖g(A)‖)), g(s,c) = clamp(s·c, 0, 1)^1.3.
- `jnb` = σ(lg b + ‖e(S)‖ − ‖e(A)‖), e(s,c) = ln(c·LR + (1−c)),
  LR = ((1+s′)/(1−s′))^0.7, s′ = clamp(s, 0, 0.8).
- `woe` = σ(lg b + 1.2·(‖w(S)‖ − ‖w(A)‖)),
  w(s,c) = −ln(1−clamp(s·c, 0, 0.7)).
- `glo` = σ(lg b + ‖h(S)‖ − ‖h(A)‖),
  h(s,c) = 2·atanh(min(s·u(c), 0.999)),
  u(c) = max(0, 2·σ(5·lg c)−1).

An edge node gets its own value from its base and edges targeting it,
recursively in the same layer. The catalog is available on acyclic maps;
cyclic maps report it unavailable, while DF-QuAD still solves them. A node's
credence vector contains DF-QuAD and the seven catalog layers. Consensus is
σ(mean(lg(clamp(c, 0.001, 0.999))) for `wlo`, `jnb`, `woe`); spread is
[min, max] across all eight built layers. Consensus feeds nothing inside.
The remaining three formulas are pinned to ComputeNet
`demo/agora/src/main/kotlin/civictech/agora/semantics/Catalog.kt:153-181`.
Here E = Σ supports − Σ attacks, where each contribution is s·c (the
edge strength times its source credence), as that file's `net` computes:

- `euler` = 1 − (1 − b²)/(1 + b·e^E).
- `qe` = b − b·h(−E) + (1 − b)·h(E), h(x) = max(0,x)²/(1 + max(0,x)²).
- `mlp` = σ(lg b + Σ supports − Σ attacks).

## 3. Value of information, cruxes, sway

Realises: F-CRD-8, F-EXP-6, F-WLS-1, F-WLS-2

Node `n` with credence `q`; root at `R`, and at `R₀`, `R₁` with `n` pinned to
0 or 1: `VoI(n) = 2 · (q·|R₁ − R| + (1 − q)·|R₀ − R|)`, summed over roots.
Cruxes: top three by VoI, ties by id. Sway: `R₁ − R₀` for the root of largest
VoI. Exploration reads the lens `both` voices, `both` bases, as a fresh map
has no person stances; a reader's cruxes use their lens. Pins are aggregate
parameters, not attitudes. **Sway on any node** (F-SHW-D4): `sways`
gives every node of the map its VoI and, for its root of largest VoI, the
answer with the node pinned true (`if-true`) and false (`if-false`) in per
mille; the direction is the sign of `if-true − if-false`. **Whom to ask**
(F-WLS-2, Later): for person P and each of the ten highest-VoI nodes C
without P's stance, `ask(P, C) = q·|R⁺ − R| + (1 − q)·|R⁻ − R|`, with P's
stance added at 1000 or 0.

## Decisions

Realises: –  the rules in force with their reasons.

None of its own; the index holds what spans.

## Not designed yet

None.
