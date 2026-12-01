# Deliberation: technical

How deliberation does what `FUNCTIONAL.md` says, on the foundation
(`../attitudes/design/TECHNICAL.md`). Interface names are proposals; section
7 holds the open questions. Ported rules cite `../computenet` `demo/agora`,
`demo/deliberate/SPEC.md` (EXP-, CRED-) and `demo/dialogue`.

The mod holds the page, the interface, the roles' jobs and private state
(queue, rounds, rejections, notes, judge cache, cassette, transcripts);
losing it costs rounds, never truth. Its aggregates link `attitudes-agg` and
form one DAG: map, credence, answer, value of information, cruxes, worklist.
They read only `deliberation.*` kinds (F-AGG-4).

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

| Kind | Subject | Value | Basis |
|---|---|---|---|
| `deliberation.setup` | question | roots (claim ids), framing (`none`, `readings`, `positions`), budget (claims, rounds), roles, judges, state (`exploring`, `paused`, `stopped`, `archived`) | — |
| `deliberation.raise` | node | empty; `prov` holds role or caller, proposer, transcript lines | — |
| `deliberation.stance` | node | per-mille, 0 to 1000 | `opinion` by default for a person; as stated |
| `deliberation.impression` | node | per-mille, model, `outside-knowledge` (counts 500) | `assessment` |
| `deliberation.suggest` | node | `to` (a member, step 5), optional per-mille, transcript lines | — |

**Voices.** Judges state impressions in `agent:judge/<profile>`; the
default is `agent:judge/jev`. Proposers raise in `agent:proposer/<profile>`,
the sorter in `agent:sorter/<profile>`. An outside agent using the toolset
states in the voice the participant granted it: `agent:judge/<name>` when
it judges, else `agent:guest/<name>`. The extractor drafts `raise` and
`stance` in the participant's name, and raises in its own voice for
speakers mapped to nobody.

Roots: the union of current `setup` roots, by id. A question's map: every
raised node that reaches a root through raised edges (F-MAP-3, -5). Only
the question's creator writes its `setup` (F-DEL-5, F-APP-3). The state
`done` is not stored: it is exploring with the stop rule met (F-EXP-7).

## 2. Credence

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
same wasm f64 digits on every home (F-AGG-1). `deliberation.answer-1` gives
each root's credence in per-mille, rounded half to even, with lens,
semantics and settled; callers read it through `answer` (F-CRD-8).

**Judge against arguments** (F-CRD-6): for each running judge J and root r,
the root's credence under the reader's lens with J's impressions taken out
of every base, against J's impression of r; opposite sides of one half are
flagged.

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
VoI. Exploration reads the lens `both` voices, `both` bases, as a fresh map
has no person stances; a reader's cruxes use their lens. Pins are aggregate
parameters, not attitudes. **Whom to ask** (step 5): for person P and each
of the ten highest-VoI nodes C without P's stance, `ask(P, C) = q·|R⁺ − R|
+ (1 − q)·|R⁻ − R|`, with P's stance added at 1000 or 0.

## 4. Worklist and roles

| `deliberation.worklist-1` need | When | Priority | Taker |
|---|---|---|---|
| `stance` | a crux without the reader's stance; a claim without any person's | VoI | person |
| `explore` | VoI × 0.5^rounds ≥ `voi-eps`, budget left | that product | proposer |
| `sort` | a round's proposals not yet sorted | age | sorter |
| `impression` | a node without a running judge's impression | 1 | judge |
| `confirm` | the participant's drafts in this deliberation | age | person |
| `ask` | ask P about C (step 5) | `ask(P, C)` | facilitator |

Roles are `../agentic-harness` profiles with no tools and no folders
(EXP-09), enabled per deliberation by its creator; each step is a job,
never a wait. An outside agent may take `impression` or `stance` items
through the toolset, claiming them as a role does (F-WRK-3).

- **Proposer** (EXP-02): the prompt holds the root, the node, its path, both
  sides, the canonical form; a link's prompt forbids disputing its source.
- **Sorter** (EXP-03, EXP-04; default profile Jev) sorts a round in one
  request and judges saturation per side. *Add* raises claim and edge in
  the proposer's voice; *duplicate* notes the proposer; *replace*, *merge*
  re-raise new text on agent-only nodes; *refine* is a private note;
  *other side* flips polarity; *undercut* attacks the edge; *drop* is
  remembered. A con against a node a judge put at ≥ 0.8 is asked again:
  dispute, undercut, or drop.
- **Judge** (CRED-01, CRED-02; default profile Jev, TypeSafe System One)
  gives impressions as assessments, with the participant's consent: a
  claim alone with the question, an edge as if its source were true. Each
  judge profile runs in its own voice; answers are cached per (judge,
  node, model).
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

`deliberation.wit` (proposal). `as` is `voice` (the caller's own agent
voice) or `draft` (in the participant's name, waiting for confirmation);
the page calls with the participant's own voice.

- `list(space) -> list<deliberation>`: question, roots, state, creator.
- `open(space, subject?, question?, positions, budget?) -> question-id`,
  idempotent per subject.
- `govern(space, question, budget?, roles?, judges?, muted?)`; `pause`,
  `resume`, `stop`, `archive`: the creator only.
- `map(space, question, lens) -> nodes, edges, credences, settled`.
- `answer(space, question, lens, semantics?) -> list<root-credence>`.
- `cruxes(space, question, lens) -> list<crux>` with VoI and sway.
- `worklist(space, question, lens)`; `take(space, question, item, ttl)`.
- `inspect(space, node, lens)`: base, every stance and impression with
  author, voice, basis, state, provenance and history; arguments with
  weights; semantics; settled.
- `raise-claim(space, question, text, target?, polarity?, as)`,
  `raise-edge(space, polarity, source, target, as)`.
- `stance(space, node, per-mille, basis?, as)`,
  `impression(space, node, per-mille | outside-knowledge, model, as)`.
- `retract(space, node, kind, as)`.
- `import(space, question, transcript, speakers)`.
- `claim-id(text)`; event `changed(space, question)`.

The interface is served three ways (foundation TECHNICAL section 7): to
the page, to other mods by watane's mod-to-mod calls, and to agents as the
MCP toolset `/mcp/deliberation`, within the consent the participant gave
(F-AGT-5). Every write puts its caller in `prov` (F-USE-3). Drafts are
confirmed only by the participant, through the foundation's `confirm`
(F-AGT-3); no call turns a draft into a person's stance.

Needs: N1 subject types and kinds `deliberation.*` (`attitudes`). N2 no-tools
agent sessions on the participant's plan (`mods:agent`, its backend stage).
N3 network to each judge's host, such as Jev's, its key kept by the host
for that host only (watane F-RUN-7; no key keeping for client mods today).
N4 jobs while the page is closed (open). N5 a mod that provides an
interface to other mods.

## 6. Page

The page is built from the foundation's kit (foundation TECHNICAL section
6) and calls only `deliberation.wit`, so it proves the interface does all
it claims (F-APP-5).

- **Management.** The deliberation list (F-PAG-1), the open form on a typed
  question or a subject picker over the space (F-PAG-2), governance for
  the creator (F-PAG-3), and the kit's attitude table under each node
  (F-PAG-4).
- **The map.** Claims as cards, edges as their own small cards on the
  connector, so an edge can be raised against (F-SHW-D1); credence bars and
  the answer from `map` and `answer`, animated from the previous value.
- **Demo seed.** A seeded question, a short script of proposer, sorter and
  judge runs, and a recorded cassette of their answers, so the demo runs in
  a preview with no agent plan (F-PAG-6, F-SHW-1).
- **Live.** The page listens to `changed(space, question)` and recomputes.

## 7. Open questions

- **Q1 Same claim, other words.** "Is the same" merges per reader and
  breaks F-AGG-1; support both ways keeps it. Until then the extractor
  reuses existing claim text.
- **Q2 Others' text to a judge** (step 5). A judge sends other members'
  claims to its host, such as Jev's, which they did not choose. Ask each
  per space, or accept while spaces are public? A privacy check: the human
  decides.
- **Q3 Quotes and suggestions** (step 5). Quote only speakers who confirmed,
  and send "Bob said X" only to Bob until private channels? The human decides.
- **Q4 Stances from words.** How sure before "I think X" is a drafted stance?
- **Q5 Agents ahead.** How many unread agent nodes before exploration waits?
