# Deliberation: technical

How deliberation does what `FUNCTIONAL.md` says, on the foundation
(`../attitudes/design/TECHNICAL.md`). Interface names are proposals; section
6 holds the open questions. Ported rules cite `../computenet` `demo/agora`,
`demo/deliberate/SPEC.md` (EXP-, CRED-) and `demo/dialogue`.

The mod holds the page, the interface, the roles' jobs and private state
(queue, rounds, rejections, notes, Jev cache, cassette, transcripts); losing
it costs rounds, never truth. Its aggregates link `attitudes-agg` and form
one DAG: map, credence, answer, value of information, cruxes, worklist.

## 1. Subjects and kinds

| Subject type | Key | `refs` | Body |
|---|---|---|---|
| `deliberation.question` | BLAKE3 of the question subject id | [question subject] | — |
| `deliberation.claim` | BLAKE3 of the canonical text | — | — |
| `deliberation.edge` | BLAKE3 of `polarity ‖ source ‖ target` | [source, target] | `support` or `attack` |

A typed question is first made a claim, the question subject. **Canonical
text** (`demo/dialogue` `ClaimKeys.kt`, the one seam that derives identity):
Unicode NFC, trim, collapse whitespace, drop one trailing `.` or `!`,
lowercase; a trailing `?` stays. The title is the first maker's text. A
subject whose key does not hash its fields is left out. Paraphrases fork (Q1).

| Kind | Subject | Value |
|---|---|---|
| `deliberation.setup` | question | roots (claim ids), framing (`none`, `readings`, `positions`), budget (claims, rounds) |
| `deliberation.raise` | node | empty; `prov` holds role, proposer, transcript lines |
| `deliberation.stance` | node | per-mille, 0 to 1000 |
| `deliberation.impression` | node | per-mille, model, `outside-knowledge` (counts 500) |
| `deliberation.suggest` | node | `to` (a member, step 5), optional per-mille, transcript lines |

Jev states impressions in the voice `agent:triage/jev`; proposers raise in
`agent:proposer/<profile>`. The extractor drafts `raise` and `stance` in the
participant's name, and raises in its own voice for speakers mapped to
nobody. Roots: the union of current `setup` roots, by id. A question's map:
every raised node that reaches a root through raised edges (F-MAP-3, -5).

## 2. Credence

`deliberation.credence-dfquad-1`, per node under a lens: `base(n) =
clamp(weighted mean of counted stances and impressions / 1000, 0.01, 0.99)`,
or 0.5 with none. Lens `people` counts `self` voices, `agents` counts agent
voices, `both` all, minus muted and dropped authors. Each argument `a` of
`n` gives `energy = credence(a) × credence(source(a))`.

**DF-QuAD** (Rago, Toni, Aurisicchio, Baroni 2016, weighted edges):
`F(xs) = 1 − ∏(1 − xᵢ)`; `ea = F(attacks)`, `es = F(supports)`; if `es ≥ ea`
then `base + (1 − base)(es − ea)`, else `base − base(ea − es)`. Monotone,
order-free, continuous at a tie, in [0, 1]; with the base clamped a single
cycle contracts. ComputeNet's exit test (100 seeds, edge-on-edge, cycles,
removals, incremental = batch) holds for it alone, hence the default.

**Solving.** Jacobi passes from every node at its base, arguments in id
order, until the largest change is below 1e-9 or 1000 passes; a node still
moving is not settled (F-CRD-4). Same inputs, order and version give the
same wasm f64 digits on every home (F-AGG-1). `deliberation.answer-1` gives
each root's credence in per-mille, rounded half to even, with lens,
semantics and settled: what other capabilities read (F-CRD-8, F-AGG-4).

**Catalog** (step 4; CRED-04, CRED-05), one aggregate each, same base:
`wlo` σ(α·logit b + k(‖S^γ‖ₚ − ‖A^γ‖ₚ)), α 1, k 2.4, p 2, γ 1.3; `jnb`
Jeffrey / naive Bayes, strength and source apart; `woe` DF-QuAD in log-odds,
−ln(1 − e); `euler`, `qe`, `mlp`; `glo`, a source at or below ½ inert. A
node's **credence vector** is its value per layer. Consensus: σ(mean logit
cᵢ over `wlo`, `jnb`, `woe`), cᵢ in [0.001, 0.999]; spread: [min, max].
Consensus feeds nothing inside; cycles are specified for `dfquad` only.

## 3. Value of information, cruxes, sway

Node `n` with credence `q`; root at `R`, and at `R₀`, `R₁` with `n` pinned to
0 or 1: `VoI(n) = 2 · (q·|R₁ − R| + (1 − q)·|R₀ − R|)`, summed over roots.
Cruxes: top three by VoI, ties by id. Sway: `R₁ − R₀` for the root of largest
VoI. Exploration reads lens `both`, as a fresh map has no person stances; a
reader's cruxes use their lens. Pins are aggregate parameters, not attitudes.
**Whom to ask** (step 5): for person P and each of the ten highest-VoI nodes
C without P's stance, `ask(P, C) = q·|R⁺ − R| + (1 − q)·|R⁻ − R|`, with P's
stance added at 1000 or 0.

## 4. Worklist and roles

| `deliberation.worklist-1` need | When | Priority | Taker |
|---|---|---|---|
| `stance` | a crux without the reader's stance; a claim without any person's | VoI | person |
| `explore` | VoI × 0.5^rounds ≥ `voi-eps`, budget left | that product | proposer |
| `impression` | a node without Jev's impression | 1 | triage |
| `confirm` | the participant's drafts in this deliberation | age | person |
| `ask` | ask P about C (step 5) | `ask(P, C)` | facilitator |

Roles are `../agentic-harness` profiles with no tools and no folders
(EXP-09), enabled per space; each step is a job, never a wait.

- **Proposer** (EXP-02): the prompt holds the root, the node, its path, both
  sides, the canonical form; a link's prompt forbids disputing its source.
- **Triage** (Jev; EXP-03, EXP-04, CRED-01, CRED-02) sorts a round in one
  request, gives impressions, judges saturation per side. *Add* raises claim
  and edge; *duplicate* notes the proposer; *replace*, *merge* re-raise new
  text on agent-only nodes; *refine* is a private note; *other side* flips
  polarity; *undercut* attacks the edge; *drop* is remembered. A con against
  a node judged ≥ 0.8 is asked again: dispute, undercut, or drop.
- **Extractor** (`demo/dialogue` stages 1 to 8): JSONL or "Name: text";
  transcript id = BLAKE3 of canonical CBOR; segments split on sentence ends.
  Rules: "X because Y" is support Y → X; "I disagree that X" a stance near
  0. Agent answers are validated, recorded in the cassette under
  BLAKE3(segment ‖ extractor version), replayed. Stances fold per (speaker,
  claim), latest turn. `prov`: transcript, turn, speaker, quote ≤ 280 bytes.
- **Facilitator** takes `ask`: a `suggest` to P, never a stance.

Starting values (`demo/deliberate/CALIBRATION.md`, to measure again):
saturation 0.22, `voi-eps` 0.01, decay 0.5, 60 claims, 3 readings or 5 positions.

## 5. Interface and needs

`deliberation.wit` (proposal): `open(space, subject, question?, positions)
-> question-id`, idempotent; `answer(space, question, lens, semantics?) ->
list<root-credence>`; `cruxes(space, question, lens) -> list<crux>` with
VoI and sway; `add-claim(space, question, text, target?, polarity?)` and
`add-stance(space, node, per-mille)`, as the participant's drafts with
`prov` naming the caller; `import(space, question, transcript)`;
`claim-id(text)`; event `changed(space, question)`.

Needs: N1 subject types and kinds `deliberation.*` (`attitudes`). N2 no-tools
agent sessions on the participant's plan (`mods:agent`, its backend stage).
N3 network to Jev's host, its key kept by the host for that host only
(watane F-RUN-7; no key keeping for client mods today). N4 jobs while the
page is closed (open). N5 a mod that provides an interface to other mods.

## 6. Open questions

- **Q1 Same claim, other words.** "Is the same" merges per reader and
  breaks F-AGG-1; support both ways keeps it. Until then the extractor
  reuses existing claim text.
- **Q2 Others' text to Jev** (step 5). Triage sends other members' claims to
  Jev's host, which they did not choose. Ask each per space, or accept while
  spaces are public? A privacy check: the human decides.
- **Q3 Quotes and suggestions** (step 5). Quote only speakers who confirmed,
  and send "Bob said X" only to Bob until private channels? The human decides.
- **Q4 Stances from words.** How sure before "I think X" is a drafted stance?
- **Q5 Agents ahead.** How many unread agent nodes before exploration waits?
