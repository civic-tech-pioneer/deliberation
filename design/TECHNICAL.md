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
| `deliberation.question` | SHA-256 of the question subject id | [question subject] | — |
| `deliberation.claim` | SHA-256 of the canonical text | — | — |
| position or reading (`deliberation.claim`) | SHA-256 of the question key, separator and canonical text | — | — |
| `deliberation.edge` | SHA-256 of `polarity ‖ source ‖ target` | [source, target] | `support` or `attack` |

A typed question is first made a claim, the question subject. **Canonical
text** (`demo/dialogue` `ClaimKeys.kt`, the one seam that derives identity):
trim, collapse whitespace, drop one trailing `.`, lowercase; a trailing `?`
stays. The title is the first maker's text. Public ids are the SHA-256 hash
of these canonical fields (implemented in this crate); C1's sequential
subject id is kept as a private physical reference. A subject whose public
key does not hash its fields is left out. Paraphrases fork (Q1). **Known
limit S269.1:** Unicode NFC is not applied until Watane's crate allowlist
offers normalization; canonically equivalent Unicode spellings may fork.

| Kind | Subject | Value | Basis |
|---|---|---|---|
| `deliberation.setup` | question | roots (claim ids), framing (`none`, `readings`, `positions`), budget (claims, rounds), roles, judges, state (`exploring`, `paused`, `stopped`, `archived`) | — |
| `deliberation.raise` | node | empty; `prov` holds role or caller, proposer, transcript lines | — |
| `deliberation.stance` | node | per-mille, 0 to 1000 | `opinion` by default for a person; as stated |
| `deliberation.impression` | node | per-mille (`outside-knowledge` stored as 500); model and `outside-knowledge` in `prov` | `assessment` |
| `deliberation.suggest` | node | `to` (a member, step 5), optional per-mille, transcript lines | — |

**Voices.** C1 stamps a direct capability call as
`agent:<full capability identity>`. In S269 the C8 Jev verdict is an
assessment in this voice; provenance names `judge:jev`, the C8 request id and
the participant. The page labels it "judge (Jev) for <participant>" from
provenance. **Known limit S269.2:** there is one judge voice per capability
until C1 supports checked role completion from a non-session result. A C5
proposer runs through C1's declared role pattern; C1 stamps that session's
role voice when it completes. A page stance is drafted for confirmation on
Attitudes. **Known limit S269.5:** C1 validates the immediate provider identity
on `state`, so an outside caller going through deliberation cannot use its own
physical C1 voice in this slice. Deliberation names that caller in `prov` for
`own` writes, but those entries still share `agent:local/deliberation` with
the judge. Two outside callers' current stances on the same node can overwrite
each other. Judge disagreement excludes only `impression` entries, preserving
caller stances in the comparison.
Roots: the union of current `setup` roots, by id. A question's map: every
raised node that reaches a root through raised edges (F-MAP-3, -5). Only
the question's creator writes its `setup` (F-DEL-5, F-APP-3). The state
`done` is not stored: it is exploring with the stop rule met (F-EXP-7).
**Known limit S269.6:** setup and budget are stored in deliberation private
state, not as C1 `deliberation.setup` entries; so are a question's roots and
framing (`logic/src/open.rs`).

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

**Judge against arguments** (F-CRD-6): for the S269 Jev judge J and root r,
the root's credence under the reader's lens with J's impressions taken out
of every base, against J's impression of r; opposite sides of one half are
flagged.

**Catalog** (step 4; CRED-04, CRED-05): seven additional layers on the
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

Node `n` with credence `q`; root at `R`, and at `R₀`, `R₁` with `n` pinned to
0 or 1: `VoI(n) = 2 · (q·|R₁ − R| + (1 − q)·|R₀ − R|)`, summed over roots.
Cruxes: top three by VoI, ties by id. Sway: `R₁ − R₀` for the root of largest
VoI. Exploration reads the lens `both` voices, `both` bases, as a fresh map
has no person stances; a reader's cruxes use their lens. Pins are aggregate
parameters, not attitudes. **Sway on any node** (S331, F-SHW-D4): `sways`
gives every node of the map its VoI and, for its root of largest VoI, the
answer with the node pinned true (`if-true`) and false (`if-false`) in per
mille; the direction is the sign of `if-true − if-false`. **Whom to ask** (step 5): for person P and each
of the ten highest-VoI nodes C without P's stance, `ask(P, C) = q·|R⁺ − R|
+ (1 − q)·|R⁻ − R|`, with P's stance added at 1000 or 0.

## 4. Worklist and roles

**Async round (S463, F-DEL-7, F-JDG-5, F-EXP-10, F-ROL-3).** Each question owns a
`watane-durable` workflow named `question-round`, keyed by its question id and
started from its creator's page. The input records its space and question. A run waits one
second before its first step, so the creator can still govern or pause a question just opened,
and ends when a step finds the question paused, stopped or archived with nothing in flight.
The creator's next resume, govern, steer or raise then starts the question's next run, keyed
by the question id and a generation number; a running run reads new governance at its next
step. **Known limit S463.1:** a resume that lands while a run is ending, after its last step
read the question paused, finds the run still running and starts none; the creator's next
change starts it. The mod exports
`watane:workflow/workflow@0.1.0` and uses its journal in its own state. Every
callable `mods:deliberation/api@0.2.0` export is async under host 0.2.0; its argument and result meanings
stay the same. C1 is the async `mods:attitudes/api@0.2.0` as shipped by S493.
The workflow journals each bounded exploration tick, which advances governed
proposers, the sorter and judges. A completed tick is read from the journal
during replay. C5 `sessions.role-turn` takes a stable key,
the profile and a tool-less text prompt, and returns answer, session and turn
or a typed error. C8 `judge` takes the saved request id with the claim and
basis and returns the verdict or a typed error. Neither result is polled.
An interrupted C5 call can have a recorded failure on retry of the same key;
the round records that failure and continues under F-EXP-8. At most three
attempts use distinct keys, each stable across recovery. Failures are retained
as question issues. A fresh page reads saved round rows and durable run status
through checked C4 calls (F-PAG-7). Recovery timers resume the workflow after
an app quit; they do not poll a judge or role call.
A C4 call that changes deliberation's own state (open, govern, pause, resume,
stop, archive, steer, raise, round-draft confirmation) commits that change on
its own through `state.commit`. After a `conflict` with a round step's commit
it reads again and redoes the change, at most three times, then returns
`state_conflict`; a raw host conflict never reaches a caller, as attitudes#148
settled for C1.

A role answer is held as a private round draft until the creator confirms it
through an additive C4 call. The round status exposes the pending draft, the
step's typed failure, and its terminal outcome to the creator. Confirmation
applies the existing sorted outcomes through C1 and is idempotent across a quit:
before the first C1 change it commits the selected replace or merge edges,
and each confirmed raise carries a draft-specific receipt in C1 history. On
retry it skips receipts already present and retracts only C1 raises still
current, then commits the confirmation marker. The receipt is carried in the
`role-result` provenance field as `draft:<draft>%3Bresult:<result>` (`%3B`
encodes the separator). There is a narrow accepted gap between allocating a
C1 subject and committing its local public-to-physical mapping: a quit there
can leave an unreachable C1 subject and a retry may allocate another (S527 AR1.1).
Replay
cannot execute confirmation; a resumed draft remains pending after a quit
(F-ROL-3). This does not give a role the participant's voice.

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

- **Proposer** (EXP-02): a tool-less C5 session per turn, through C1's
  role pattern on a round item (below) before S463; the async round uses C5
  `role-turn` directly and holds the answer for confirmation. **Known limit S269.7:** its prompt
  has the question, the target and, for a link, its source and target, but
  not the path from the target to the root. The link prompt forbids
  disputing its source (F-EXP-5). Positions are root claims keyed by their question;
  other claims retain their shared text key. The position key change needs no
  migration because no space holds real data yet.
- **Sorter** (EXP-03, EXP-04; default profile Jev) sorts a round in one
  request and judges saturation per side. *Add* raises claim and edge in
  the proposer's voice; *duplicate* notes the proposer; *replace*, *merge*
  re-raise new text on agent-only nodes; *refine* is a private note;
  *other side* flips polarity; *undercut* attacks the edge; *drop* is
  remembered when the creator confirms the round draft. A con against a node a judge put at ≥ 0.8 is asked again:
  dispute, undercut, or drop. **Known limit S336.1:** the sorter runs on
  its own agent profile (`sorter`), not Jev, and neither saturation per side
  nor the ≥ 0.8 re-ask is built yet.
- **Judge** (CRED-01, CRED-02; default profile Jev, TypeSafe System One)
  gives impressions as assessments, with the participant's consent: a
  claim alone with the question, an edge as if its source were true. Each
  live Jev verdict uses deliberation’s capability voice with checked
  provenance; answers are cached per (judge, node, model).
- **Extractor** (`demo/dialogue` stages 1 to 8): JSONL or "Name: text";
  transcript id = SHA-256 of canonical JSON turns (S343: the allowlist has no BLAKE3 or CBOR crate); segments split on sentence ends.
  Rules: "X because Y" is support Y → X; "I disagree that X because Y" and "I disagree with X because Y" are attack Y → X; "I disagree that X" a stance near
  0. Agent answers are validated, recorded in the cassette under
  an idempotent C5 key of transcript id and extractor version, replayed. The extractor responds with `{"items":[{"turn":1,"claim":"...","because":"...","stance":800}]}`; invalid items carry a rejection reason. Stances fold per (speaker,
  claim), latest turn. `prov`: transcript, turn and speaker; the source record holds a quote of at most 280 bytes only with consent.
- **Facilitator** takes `ask`: a `suggest` to P, never a stance.

**Exploration plan** (S331, F-EXP-6, F-EXP-7, F-SHW-D5). Under the lens
`both`, each node of the map has priority `VoI × 0.5^rounds`, where `rounds`
counts the proposer rounds started on it. A creator's steer per node is
`auto` (the rule), `expand` (next, whatever its priority; used up when its
round starts) or `stop` (never). The queue is every node, expanded first,
then by priority, ties by id, stopped last. A round starts when the
previous one is done, on the first node that is expanded or has priority
≥ `voi-eps`. Rounds used are the rounds started; claims used are the claim
nodes of the map other than the positions. Exploration stops, and says
which: `creator` (stopped or archived), `budget` (rounds used ≥ rounds, or
claims used ≥ claims), or `threshold` (no node left to explore). With the
default budget of one round, the root's round is the only one, as before.

**Rounds** (S336, F-EXP-1, F-EXP-3 to F-EXP-5, F-EXP-9, F-ROL-1). The
creator's `roles` name the proposers (`proposer`, `proposer-2`) and the
`sorter`; each name is also its agent profile, and each runs under its own
C1 role on deliberation's round items: `proposer-round`,
`proposer-2-round`, `sorter-round`, item and worklist kind
`deliberation.worklist`, output kind `deliberation.raise` in the old path.
`open` and `govern` declare them; the owner enables them in Attitudes.
S463 uses the participant's C5 allowance for the same profiles. A round on a
node gives each governed proposer a turn, in the order of `roles`. Each
turn is a new round item: a C1 subject of kind `deliberation.worklist`,
title `<profile> round <n>`, body a compact JSON object with sorted keys:
`role` (`proposer`), `question` (the question's text), `target` (a claim:
`kind`, `text`; an edge: `kind`, `polarity`, `source` and `target` texts),
`ask` (the claim ask, or the link ask: why the link holds or fails as if
its source were true, never whether the source is true), `earlier` (the
proposals of the earlier turns of this round: `by`, `polarity`, `text`) and
`rejected` (the texts dropped for this node before). A proposer answers
`{"proposals":[{"text","polarity"}]}`, one to six in canonical form (the
older single `{"text","polarity"}` is read as one). Then, when `roles`
holds `sorter`, one sorter item, `role` `sorter`, with `question`,
`target`, `ask`, `proposals` (`by`, `polarity`, `text`, by index) and
`nodes` (the question's map, up to 24 by id: a claim's `id`, `kind`,
`text`; an edge's `id`, `kind`, `polarity`, `source`, `target`). It answers
`{"sorted":[{"proposal","outcome","node"?,"text"?}]}`; outcomes `add`,
`duplicate`, `replace`, `merge`, `refine`, `other-side`, `undercut`,
`drop`. A proposal the sorter left out, or every proposal of a round
without a sorter, is `add`. Before sorting, a proposal whose canonical text
was dropped for this node, or (on an edge) is its source's, is dropped
with its reason (F-EXP-9, F-EXP-5). Applying: `add` raises claim and edge on
the target; `other-side` the same with the other polarity; `undercut`
attacks the named edge; `duplicate` and `refine` write nothing and name the
node; `replace` and `merge` raise the new text with each edge of the named
claim and retract deliberation's raise of that claim and those edges;
`drop` remembers the canonical text for the node. S463 keeps these outcomes
as a draft until the creator confirms. **Replace and merge are
guarded** (F-EXP-4): a claim that a person raised (a raise in its C1 history
without a role result) or took a stance on (a stance or draft in a voice
that is not `agent:`), or a root, is never touched; the proposal is added
instead, noted "kept: a person raised or took a stance on it". Each
proposal's outcome is stored per node and read through `proposals`. A turn
or the sorter that fails three times is skipped and shown as
`<governed role> skipped:` (`proposer skipped:`, `proposer-2 skipped:`,
`sorter skipped:`), and the round goes on (F-EXP-8); when the recorded
root lands, each proposer's skip is cleared; a disabled
role waits as before. **Pause and stop** (F-DEL-4) cancel the queued rounds
and keep the question's timer only while a round is in flight; that round's
turns, sorting and writes finish, a failed step is not retried, and then
nothing more is added (a stopped question schedules no further tick).
The recorded demo's single proposal on the root still lands through
`proposer-claim`.

Starting values (`demo/deliberate/CALIBRATION.md`, to measure again):
saturation 0.22, `voi-eps` 0.01, decay 0.5, 60 claims, 3 readings or 5 positions.

## 5. Interface and needs

`mods:deliberation@0.2.0/api` is C4. Every callable function is async. All checked operations return
`result<T, string>`; errors name the failed validation, access or dependency
cause. These are the S269 signatures. Later steps may add calls and records,
but cannot change these:

```wit
list: async func(space: string) -> result<list<deliberation-record>, string>;
open: async func(space: string, subject: option<string>, question: option<string>, positions: list<string>) -> result<string, string>;
open-readings: async func(space: string, subject: option<string>, question: option<string>, readings: list<string>) -> result<string, string>;
govern: async func(space: string, question: string, budget: option<budget>, roles: option<list<string>>, judges: option<list<string>>, muted: option<list<string>>) -> result<_, string>;
pause: async func(space: string, question: string) -> result<_, string>;
resume: async func(space: string, question: string) -> result<_, string>;
stop: async func(space: string, question: string) -> result<_, string>;
archive: async func(space: string, question: string) -> result<_, string>;
map: async func(space: string, question: string, lens: lens) -> result<map-view, string>;
answer: async func(space: string, question: string, lens: lens, semantics: option<string>) -> result<list<root-credence>, string>;
cruxes: async func(space: string, question: string, lens: lens) -> result<list<crux>, string>;
worklist: async func(space: string, question: string, lens: lens) -> result<list<work-item>, string>;
inspect: async func(space: string, node: string, lens: lens) -> result<node-detail, string>;
raise-claim: async func(space: string, question: string, text: string, target: option<string>, polarity: option<polarity>, mode: write-mode) -> result<string, string>;
raise-edge: async func(space: string, question: string, polarity: polarity, source: string, target: string, mode: write-mode) -> result<string, string>;
stance: async func(space: string, node: string, per-mille: u16, basis: basis-kind, mode: write-mode) -> result<string, string>;
retract: async func(space: string, node: string, kind: string, mode: write-mode) -> result<_, string>;
impression: async func(space: string, question: string, node: string, per-mille: option<u16>, model: string) -> result<string, string>;
claim-id: async func(text: string) -> string;
demo-item: async func(space: string, node: string) -> result<string, string>;
run-demo: async func(space: string) -> result<string, string>;
```

S331 adds, compatibly (section 3, section 4 exploration plan):

```wit
enum steer-mode { auto, expand, stop }
record node-sway { node: string, root: string, voi: f64, if-true: u16, if-false: u16 }
record queue-item { node: string, voi: f64, rounds: u32, priority: f64, steer: steer-mode }
record exploration-record { state: string, now: option<string>, next: option<string>, queue: list<queue-item>, stopped: option<string>, claims-used: u32, rounds-used: u32, budget: budget, threshold: f64 }
sways: async func(space: string, question: string, lens: lens) -> result<list<node-sway>, string>;
exploration: async func(space: string, question: string) -> result<exploration-record, string>;
steer: async func(space: string, question: string, node: string, mode: steer-mode) -> result<_, string>;
```

S352 adds, compatibly (section 4, Catalog; the existing answer call is unchanged):

```wit
record semantics-reading { semantics: string, per-mille: option<u16> }
record research-node { node: string, readings: list<semantics-reading>, consensus: option<u16>, spread-low: option<u16>, spread-high: option<u16> }
research: async func(space: string, question: string, lens: lens) -> result<list<research-node>, string>;
```

`research` returns one `research-node` per active node, by node id. Its
semantics readings come in the order `dfquad-1`, `wlo`, `jnb`, `woe`, `glo`; on a cyclic
map only `dfquad-1` has a value, and `consensus`, `spread-low` and
`spread-high` are none. `answer` with a named layer (`wlo`, `jnb`, `woe`,
`glo`) gives `judge-disagrees` false: the judge comparison belongs to the
default `dfquad-1` semantics reading only.

S336 adds, compatibly (section 4, rounds):

```wit
record proposal-record { round: u32, proposer: string, text: string, polarity: polarity, outcome: string, node: option<string>, note: string }
proposals: async func(space: string, question: string, node: string) -> result<list<proposal-record>, string>;
```

`proposals` lists what each proposal of the rounds on `node` became, oldest
first: `node` is the node it added, flipped, undercut with, replaced or merged
into, or the existing node it duplicates or refines; none for `drop`.

S463 adds `round-progress` and `confirm-round-draft` to C4. The first returns
the durable run state, issues and only the creator's pending role drafts. The
second checks the creator and applies one draft to C1 before recording its
confirmed outcome.

The record is `exploration-record` because WIT gives a record and a function one namespace; callers see only its fields.
`sways` lists every node of the reader's map, by node id. `exploration`
reads under the lens `both`: `now` is the node of the round in flight,
`next` the node the next round takes, `stopped` is `creator`, `budget` or
`threshold` (none while a round is in flight or the question is paused).
`steer` is the creator's, like `govern`; it refuses an unknown node
(`unknown_node`) and an archived question.

`claim-id(text)` derives the shared claim key only. A position also needs its
question key, so callers obtain its id from the `roots` of the question's
`list` record rather than using `claim-id(text)`.

`subject` and `question` are mutually exclusive in `open`; a typed question
is made into a claim subject first. The same subject in a space returns the
same deliberation id. `positions` has at most five entries; duplicate canonical positions return `duplicate_positions`. `open-readings` accepts one to three readings; zero returns `too_few_readings`, more than three `too_many_readings`, and duplicate canonical readings `duplicate_readings`. Non-empty roots of the other framing return `mixed_positions_and_readings`; `open` with no positions finds an existing readings deliberation. `govern` uses
TECHNICAL 5's plural names and optional lists so subsequent steps add roles
and judges compatibly. `roles` accepts `proposer`, `proposer-2` and
`sorter` (S336; a repeat is `duplicate_role`), and `judges` the C8 Jev
provider; other entries are refused with their cause.
`answer` accepts absent semantics or `dfquad-1` for the default; `wlo`, `jnb`, `woe`, `glo`, `euler`, `qe` and `mlp` return named root semantics readings on acyclic maps. Other names are refused with `unsupported_semantics`; a cyclic map returns `semantics_unavailable` for a named catalog layer. `research` returns the eight semantics readings, consensus and spread for every active node under the same lens, with absent catalog semantics readings on cycles.
**Known limit S300 MCP:** C4 refusals reach MCP as bare codes; next steps are the page's.

A `lens` names `voices` (people, agents, both), `basis` (opinion, assessment,
both), and dropped authors or voices. `map-view` names each claim and edge,
with an edge's source, target and polarity, per-mille credence and settled
flag. `node-detail` includes the base, arguments with weights and current
C1 raises, stances and impressions with author, voice, basis, state and provenance.
Raises are for VoiceMark attribution and retraction controls, not percentages.
**Known limit:** C1 has no history read (attitudes#29); `inspect` returns
current entries only, and the page says so. `root-credence` gives per-mille,
semantics and settled. `crux` gives VoI and sway as finite floats, top three
ordered by descending VoI then node id. `work-item` names crux, stance,
impression, confirm and failure needs; since S331 a `crux` item appears only
while the reader has no stance on it (voice `self`, stated or draft) and a
`stance` item only while the node has no person's stance (any voice not
`agent:`).

`write-mode` is `own` or `draft`. In S269 a person's page stance is a
`draft` for the participant to confirm. The page shows its pending state and a
link to the attitudes page, where the participant confirms it; only then
does it count and move the answer and cruxes. This is the human-approved
interim from rating S248 and ranking S249. Callers cannot name an arbitrary
author or role voice. The
caller is in C1 provenance. A role's identity and voice are supplied by C1's
role mechanism. An edge is a subject whose source or target may be another
edge. `raise-claim` either has both target and polarity or neither. Raising
never gives a stance. A stance is 0–1000; an impression is an assessment.
`retract` with `mode: own` clears only deliberation's own C1 voice, including
page-raised nodes that carry its voice; a page stance is a draft and is dropped
by the participant on the Attitudes page. The detail puts that draft's Drop
link beside its percentage. **Accepted risk AR4.1:** a page raise uses Deliberation’s capability voice, so it cannot be identified as the person’s own raise. **Accepted risk S343 AR1.1:** a page raise with the same text replaces the extractor's raise because both use that capability voice; the transcript record still identifies the source turn. **Accepted risk AR1.1:** after a proposer role is enabled on an open question, the old off line may remain for about 60 seconds until pickup; C4 `api.map` exposes no pending-role state to distinguish waiting from pickup. **Known limit S309.2:** a confirmed person's
stance has C1 voice `self`. Deliberation has no participant-authenticated C1
clear for it, so its detail offers only an Attitudes link. Attitudes now has a current-stance Retract control and a `subject`/`kind` link. The detail uses `stance-target` to hand the participant to that control. A confirmed stance is still cleared on the Attitudes page. C1's voice check is unchanged.

The world imports C1 API, C5 sessions, C7 timers and timer sink,
C8 judge, and host state and caller; it exports `api`, timer sink and
`watane:workflow/workflow@0.1.0`. The
page and other callers use this same interface. `changed(space, question)`
notifies readers to re-read checked calls. Watane's `Call { interface, provider }` grant controls C8 and
can be withdrawn. A refusal is shown as "judge not available", not made into
a verdict. Deliberation holds no Jev key, account or origin. Its own durable
C7 timers used to run proposer and judge polling jobs. S463 replaces those
jobs with awaited workflow steps; timers now start exploration while the page
is closed and recover unfinished workflows. Each failed step gets at most
three attempts in all, except that `role_disabled` does not consume an attempt for a proposer step.
When a proposer role is disabled, its next attempt is scheduled after one minute without consuming its failure budget. Enabling the role later lets the same question explore; other failures remain capped at three attempts.
**Known limit S303 R1.1:** proposer rows already capped by `role_disabled` before S303 stay stuck; pre-release stored data is not upgraded.
**Known limit S303 R1.3:** an exploring question with its proposer role off calls C1 once per minute without an end, and a newly enabled role may take about one minute to be noticed.
**Known limit S277.13:** a node capped after repeated judge failures is not
re-asked automatically when a C8 grant arrives later; the creator must reopen
the work under a future retry control. A `changed` handler re-reads through
checked C4 calls but does not inspect the event's `from` or `interface` fields;
those fields carry no authority and cannot select data to read.
**Known limit S303 R2.1** (narrowed by S336): a round step that fails three times (other than `role_disabled`) is skipped and the round goes on; the skipped turn is not asked again in that round, and a retry control is still to come.
For host-initiated timer calls, `caller:` in raise provenance records the
deliberation capability identity, since the host is not a participant.
**Accepted risk R1.1:** `scripts/c4_contracts.py` temporarily writes
`../attitudes/.watane-dev.json` and restores it in `finally`; a killed local
run can leave that sibling modified. CI runners are disposable.
**Accepted risk R1.2:** issues persisted in the older `judge not available: X`
form are not cleared by the per-node issue cleanup. The section 4 no-migration
rule applies because no space holds real data yet.
**Known limit R2.6:** retries can occur sooner than their per-row backoff
when another job schedules an earlier tick.
C1's former `run-role` and `complete-role` calls are absent from its 0.2.0 API.
S463 awaits C5 directly and keeps its output as a private draft until confirmation.
The resulting confirmed claim and edge
subjects are raised by deliberation in its capability voice; provenance
links the role result. This is a known C1 limitation for new subjects. C8 verdicts are stored as assessments in
deliberation's capability voice with judge, request id and participant in
provenance, and the page derives the judge label from that provenance.
**Known limit S269.8:** the capability identity is currently pinned to
`local/deliberation`; a published identity needs a checked source for its
namespace before it can own C1 kinds.
**Known limit S269.3:** `open` accepts a typed question, or an external
subject only when its kind has a participant-approved C1 read grant for
deliberation. The page accepts subject IDs only through C1's checked read of approved
kinds; its known-subject list contains previously opened subjects. **Known limit S269.4:** the page's
personal stance is drafted and confirmed on attitudes' page until C1 can
check the originating participant through an interaction signature.
**Known limit S269.9:** a C4 caller can add a well-formed external kind to declared reads before C1 verifies the subject. C1 still requires a separate participant approval, so declaration alone grants no read. S300 refuses malformed kinds without storing them and removes invalid kinds left in older stores before retry.

**Known limit R2.2:** if C1 role declaration fails after `open` creates its
question subject, that question can remain without governance; a later open
returns the existing id. The owner must resolve the declaration failure
before retrying through a fresh question.

`demo-item` remains available for an owner to inspect a C4-owned claim's
physical C1 ID. **D-S309 (Deputy, 2026-12-03):** `run-demo(space)` starts the
shipped question from the page or another C4 caller. It creates its subjects
without live attitudes, declares the proposer and demo judge roles, then
replays their shipped answers through C1 `api.replay` as deliberation. After
both recorded results exist, it materializes the proposal and opens the live
map. A retry reuses the question and skips recorded answers already present;
it never replays over a live attitude. C1's replay gate is unchanged.
**Known limit S309.1:** first use still needs Attitudes grants and enabled
roles for the selected demo space. A refusal names the needed action there. After a grant the viewer clicks Start offline preview again in the preview space, or Explore live again in `demo` for a typed question. This
replaces the S269 owner-page cassette handoff as the recorded offline preview path. It previews F-PAG-6; the typed live demo on the page delivers F-PAG-6 by composing `open` and `govern` with two proposer roles, Jev and a small budget.
It can also replay into any approved empty space with roles enabled; C1
refuses a space with live attitudes and stamps replay entries recorded.

S343 adds `import-transcript`, `transcripts`, `transcript-nodes`, `utterances` and `stance-target` to C4. An import accepts JSONL `speaker`/`text` objects or `Name: text`, a mapping of every speaker to `self` or `nobody`, quote and agent consent. It keeps lines and rejected items in host state. A self-mapped claim and stance are C1 drafts. A nobody-mapped claim and edge are C1 raises in the extractor attribution; a nobody stance is rejected. An agent request uses C5 sessions with profile `extractor` only on consent, keyed by transcript id, extractor version and retry attempt; a pending session is polled on another import call, and a failed session frees the next attempt. The page shows claim text separately from a verbatim quote, which is stored only with quote consent. A completed transcript caches the first mapping and both consent choices. Reimport with a different mapping or agent consent is refused with `transcript_mapping_changed` or `transcript_agent_consent_changed`. Changing quote consent is refused with `transcript_quote_consent_changed`; withdrawal also erases every stored quote before the refusal, so `transcripts` and `utterances` no longer return one. Repeating the same import reads its record and does not ask C5 again. `stance-target` gives the physical C1 subject and stance kind for Attitudes' linked current-attitude view, where the participant can retract it. `transcript-nodes` lists imported node ids and titles for the page's selectors. A transcript node can be inspected and stanced before it reaches a root; it has a neutral 500 detail until it is linked. Connecting it to a root makes it appear in the argument map (section 1, F-MAP-3).

**Known limit S343 AR1.2:** all transcripts in all spaces share one `deliberation-transcripts-v1` host-state blob, rewritten on each import; a per-transcript key is needed if the number of large transcripts grows.

**S360 `impression`** (F-JDG-1, F-USE-1): a C4 caller whose `caller:<identity>`
the creator put in the question's `judges` gives an impression on a node of
that question's map; `none` is "outside my knowledge" and is stored as 500. It
is a `deliberation.impression` assessment in deliberation's capability voice
(as every write, S360 voice ruling), with `prov` source
`caller:<caller>;operation:impression;judge:caller:<caller>;participant:<creator>;model:<model>[;outside-knowledge]`
(`%` and `;` in the model escaped); the page labels it "judge (<caller>) for
<participant>". It refuses `judge_not_enabled`, `impression_out_of_range`,
`invalid_model` (empty or over 200 bytes) and `node_not_in_question`.
`govern` accepts `jev` and `caller:<identity>` judges, each once. An
impression counts in a question's answer, map, cruxes and detail only while
its judge (`caller:<identity>`, or `jev` for C8 and recorded verdicts) is in
that question's `judges`; switching a judge off drops its impressions, and
switching it on again restores them. **Known limit S360.1:** an outside
impression shares deliberation's capability voice with Jev and every other
capability write, so on one node the later of an outside and a Jev impression
replaces the earlier, judge disagreement (F-CRD-6) treats both as one judge,
and muting one outside caller apart from the others needs a per-caller voice
(with F-JDG-4). An impression is not retracted through C4 in S360.

The S269 WIT omitted `impression`, `take`, framing and semantics catalog calls; their later addition is compatible. Needs: N1 C1
subject types, kinds and aggregate source; N2 C5 tool-less sessions under a
participant-enabled C1 role; N3 C8 judge through a withdrawable Watane Call
grant, with the C8 fake or scripted Jev for tests; N4 C7 durable timers for
jobs while the page is closed; N5 Watane mod-to-mod interface linking for C4.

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
  **Known limit A1.1:** the shared kit shows a question's subject ID behind the
  "Question subject ID" disclosure in the management list. It can be copied into the approved subject
  field; it is not an issue or refusal.
- **What to look at next** (S331). The worklist sits beside the map (above
  it at phone width) and is always visible: cruxes without your stance,
  claims without a person's stance and your unconfirmed drafts, each with its
  action taken in place (a stance item opens a stance control inside the
  worklist; a draft links to Attitudes) (F-SHW-5, F-WLS-1). Each node shows
  its sway on hover or focus: the answer if it is true and if it is false,
  with an arrow for the direction (F-SHW-D4). The exploration panel shows the
  "now" line (the round in flight, or the next node), the queue with Auto,
  Expand and Stop per node for the creator, why exploration stopped and the
  budget used (F-SHW-D5, F-EXP-7, F-DEL-3).
- **What proposals became** (S336, F-EXP-3). A node's detail lists each
  proposal of the rounds on it, from `proposals`: the proposer in words
  ("Proposer 2"), for or against, its text, the outcome in words (added,
  duplicate of, replaced, merged into, refined, added on the other side,
  undercuts, dropped), a link to the node it made or names, and the note.
  The list loads when the node opens. **Known limit S336.2** (accepted risk,
  review S336 r1): a response is kept when its node is the open one, so
  opening A, then B, then A again quickly can show the first A response if it
  arrives after the second; it needs rapid repeated navigation and an
  out-of-order reply, and opening the node again corrects it.
- **What moved** (S331, F-SHW-D1, F-SHW-2). A node that arrives after the
  first read lands with a short motion and a "New" mark; a node whose
  credence moved by 10 points or more keeps a "Moved" mark with the change
  for eight seconds; the answer and each node's percentage glide through the
  kit's `AggregateValue`. Under reduced motion nothing moves; the marks stay,
  as text.
- **Demo seed, offline preview.** The page calls `run-demo` once to open the shipped shade-tree question in a separate `demo-preview` space by default; the viewer can choose another empty preview space. `ui-src/public/demo/cassette.json` and `judge.json` pin the proposer and judge answers used by that operation. C1 stamps each as recorded; deliberation then materializes the argument, and the page opens its map. A role refusal in an empty preview space leaves an opened question listable and paused with zero rounds used: it schedules no proposer or judge tick. A refusal for any reason (`live_attitudes_present` among them) in a space that already holds another question or live deliberation attitudes opens no preview question. Once grants and roles are ready, a successful retry resumes that question. **Known limit AR3.1** (accepted risk): if one caller creates a paused preview and a different caller retries it, creator authorization refuses the retry with `not_creator`; use a new empty preview space. **Accepted risk AR-S392.1:** a role-refused preview can still add a paused question in a space whose only live attitudes come from another capability, because C1 `replay` checks roles before live attitudes and deliberation reads no other capability; the fix is that ordering in attitudes C1. This S309/S316 preview does not deliver F-PAG-6. The typed live demo calls `open` in `demo` on the viewer's question, then `govern` with `proposer`, `proposer-2`, `jev`, one round and four claims; the map's Exploration and failure lines show the live status (F-PAG-6, F-SHW-1). The person may confirm a draft stance in Attitudes to move the answer. First-use grants and role enablement remain S309.1.
- **Live.** The page re-reads on Watane's `event`/`changed` with matching
  `args`, and on a bare reconnect `changed`. **Known limit R2.5:** timer ticks
  may emit `changed` even when no entry was written, causing extra re-reads.
  **Known limit S303 R1.2:** C1 marks every confirmed draft `agent-assisted:`, so a page-authored draft and an agent-authored draft share the same label after confirmation.
  **Known limit S303 R1.4:** the kit shows `agent:local/deliberation` on a person's row when the capability supplied its agent voice; hiding that voice id needs an Attitudes kit change.

The Chromium layout check (`ui-src/scripts/layout.mjs`, `.github/workflows/layout-ci.yml`) runs at 375 and 1280 px. It measures nested argument widths, the two-line crux clamp, transcript clipping, the selected-line frame and reduced motion. Its markup is a hand-written fixture using the page's CSS; the check also applies a bad frame and clipped transcript mutation to prove those measurements fail.

**Accepted risk AR2.1 (S365 r2):** at 1280 px the real page's transcript box can extend below the sticky side panel's visible bottom (#117 c). Its text remains reachable by scrolling that panel. Undo: fix the side panel height and add a real-length transcript to the browser layout fixture, then assert the transcript box remains in view.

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

## Readings as roots

`api.open-readings(space, subject, question, readings)` adds a C4 entry point without changing `open`. It accepts one, two or three readings. Reading ids use the question-scoped position key and remain claim subjects, so the existing map, answer, research, crux, sway and exploration paths consume them as roots. The page's map labels each answer value with its root title; the list card shows the values in root order, unlabelled. A question opened again keeps its first roots and framing: opening it again with no roots, or with roots of its own framing, returns it unchanged (the new roots are ignored); positions on a question opened with readings, or readings on one opened with positions or with no roots, are refused with `mixed_positions_and_readings`.
