# Deliberation map: technical specification

How the map capability realises its FUNCTIONAL: subjects and kinds, the worklist and roles, the
interface and its needs, the page, the open questions and readings as roots. It holds sections 1, 4,
5, 6, 7 and 8 of deliberation's numbering; credence, answers, value of information and cruxes are the
credence capability's (TECHNICAL 2 and 3).

## 1. Subjects and kinds

Realises: F-DEL-1, F-DEL-2, F-DEL-5, F-DEL-6, F-MAP-*, F-STN-*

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
of these canonical fields, computed in this crate; C1's sequential subject id
is kept as a private physical reference. A subject whose public key does not
hash its fields is left out. Paraphrases fork (Q1). Unicode NFC is not
applied, because Watane's crate allowlist offers no normalization:
canonically equivalent Unicode spellings may fork.

| Kind | Subject | Value | Basis |
|---|---|---|---|
| `deliberation.setup` | question | roots (claim ids), framing (`none`, `readings`, `positions`), budget (claims, rounds), roles, judges, state (`exploring`, `paused`, `stopped`, `archived`) | — |
| `deliberation.raise` | node | empty; `prov` holds role or caller, proposer, transcript lines | — |
| `deliberation.stance` | node | per-mille, 0 to 1000 | `opinion` by default for a person; as stated |
| `deliberation.impression` | node | per-mille (`outside-knowledge` stored as 500); relay request in `prov` (legacy entries carry model) | `assessment` |
| `deliberation.suggest` | node | `to` (a member, Later), optional per-mille, transcript lines | — |

**Voices.** C1 stamps direct capability writes as `agent:<identity>` and a
labelled relay as `agent:<identity>/<role>/<profile>/judge/<label>`.
Deliberation declares `judge-claim` and `judge-edge` roles (profile `jev`,
assessment, stated), for the corresponding C1 node kinds. The participant
enables both roles for the space on the Attitudes page before live judging;
C1 roles let every outside caller listed in the question's judges relay under them; they are not protected per-caller roles.
C1 also checks the normal kind grants. A C8 verdict relays under label `jev`.
An outside C4 `impression` authenticates its immediate caller and derives a
stable label `c` plus the first 63 hex digits of SHA-256 of that identity.
The caller cannot supply a label. Its full identity stays in provenance and
on the page. A different caller thus cannot claim an existing judge label
except by a SHA-256 prefix collision. A role is parsed after the identity's
two segments; the judge label is after the literal `judge` segment, never
found by counting backwards from the end of an arbitrary voice. Jev and
outside callers each have a separate current attitude on the same node.
A judge owns its `judge-claim` and `judge-edge` voices by their shared checked label; muting either drops both, and a without-judge answer removes both impressions.
When a labelled impression exists for the same judge and node, it supersedes the legacy unlabelled impression even if the labelled voice is muted. Legacy unlabelled impressions retain
their direct capability voice and provenance label, and remain readable.
Legacy impressions can be muted only by their shared voice until re-judged under a labelled relay.
A C5 proposer uses its own role voice. A stance from deliberation's own page is a direct C1 self statement and counts immediately. Other direct writes continue in the capability
voice; outside caller stances can still replace each other. Judge
disagreement considers only current impressions in each judge voice.
Roots: the union of current `setup` roots, by id. A question's map: every
raised node that reaches a root through raised edges (F-MAP-3, -5). Only
the question's creator writes its `setup` (F-DEL-5, attitudes `F-APP-3`).
The state `done` is not stored: it is exploring with the stop rule met
(F-EXP-7). Setup and budget are stored in deliberation's private state, not
as C1 `deliberation.setup` entries; so are a question's roots and framing
(`logic/src/open.rs`).

## 4. Worklist and roles

Realises: F-DEL-3, F-DEL-4, F-DEL-7, F-JDG-*, F-EXP-*, F-TRN-2, F-TRN-3, F-TRN-4, F-TRN-6, F-WLS-1, F-ROL-*

**Async round** (F-DEL-7, F-JDG-5, F-EXP-10, F-ROL-3). Each question owns a
`watane-durable` workflow named `question-round`, keyed by its question id and
started from its creator's page. The input records its space and question. A
run waits one second before its first step, so the creator can still govern
or pause a question just opened, and ends when a step finds the question
paused, stopped or archived with nothing in flight. The creator's next
resume, govern, steer or raise then starts the question's next run, keyed by
the question id and a generation number; a running run reads new governance
at its next step. A resume that lands while a run is ending, after its last
step read the question paused, finds the run still running and starts none;
the creator's next change starts it. The mod exports
`watane:workflow/workflow@0.1.0` and uses its journal in its own state. Every
callable export of `mods:deliberation/api@0.2.0` is async (host 0.2.0). C1 is
the async `mods:attitudes/api@0.2.0`.
The workflow journals each bounded exploration tick, which advances governed
proposers, the sorter and judges. A completed tick is read from the journal
during replay. C5 `sessions.role-turn` takes a stable key,
the profile and a tool-less text prompt, and returns answer, session and turn
or a typed error. C8 `judge` is one awaited call: it takes the saved request
id with the claim and basis and returns the verdict or a typed error. Neither
result is polled.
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
`state_conflict`; a raw host conflict never reaches a caller.
Not protected (S558 AR2.1, accepted): two `run-demo` calls started at once can return
`state_conflict`, as with `finish_open`; each caller may retry its preview.
Not protected (S589 AR1.1, accepted): after a failed governance re-read, Save with one budget box edited sends the other box's last-read value, so it can revert that half of a budget another tab saved. Retry saved governance, or editing both boxes, avoids it.
The live C4 check cannot hold a round open; `run-demo` may land after the round ends. It checks a typed return without an intentionally competing write, not overlap with an in-flight round (S586 F2.1, accepted).
Not protected (S563 R1.b, accepted): a conflicting final flush after a successful open can return `state_conflict` after the question was committed; retry then finds it already open and does not start its round. The creator's next `govern`, `resume`, `steer` or raise on the question starts its round through `explore_on` and `continue_round`; the page's retry of open does so because it governs after opening.
S586 closes S563 R2.a: when tabs open questions in one space concurrently, a losing tab's typed `state_conflict` alert survives the winner's changed-event list refresh, so the person can retry opening the question.
Watane host rc.10 can panic at `async_instance.rs:972` during overlapping calls or plain page loads with running rounds (watane#822, S563 R1.a); this is a host limit. `scripts/regress_S563_open_never_raw_409.py` accepts HTTP 422 only with body `{"error":{"code":"trap","message":"the mod instance ended before its call returned"}}`, while still rejecting a raw 409.

A role answer is held as a private round draft until the creator confirms it
through an additive C4 call. The round status exposes the pending draft, the
step's typed failure, and its terminal outcome to the creator. Confirmation
applies the existing sorted outcomes through C1 and is idempotent across a quit:
before the first C1 change it commits the selected replace or merge edges,
and each confirmed raise carries a draft-specific receipt in C1 history. On
retry it skips receipts already present and retracts only C1 raises still
current, then commits the confirmation marker. The receipt is carried in the
`role-result` provenance field as `draft:<draft>%3Bresult:<result>` (`%3B`
encodes the separator). A quit between allocating a C1 subject and committing
its local public-to-physical mapping can leave an unreachable C1 subject
(Decisions). Not protected (S553 AR1.1): a confirmation retried after a quit, when its
target was retracted or cut off from every root in between, returns `node_missing` instead of the claim id it already
published. Not protected (S555 AR1.1): a confirm and a dismiss of the same draft at the same
moment (two tabs of its creator) can record the draft as dismissed while its claim is published. Replay
cannot execute confirmation; a resumed draft remains pending after a quit
(F-ROL-3). This does not give a role the participant's voice.

| `deliberation.worklist-1` need | When | Priority | Taker |
|---|---|---|---|
| `stance` | a crux without the reader's stance; a claim without any person's | VoI | person |
| `explore` | VoI × 0.5^rounds ≥ `voi-eps`, budget left | that product | proposer |
| `sort` | a round's proposals not yet sorted | age | sorter |
| `impression` | a node without a running judge's impression | 1 | judge |
| `confirm` | the participant's drafts in this deliberation | age | person |
| `ask` | ask P about C (Later) | `ask(P, C)` | facilitator |

Roles are `../agentic-harness` profiles with no tools and no folders
(EXP-09), enabled per deliberation by its creator; each step is a job,
never a wait. An outside agent may take `impression` or `stance` items
through the toolset, claiming them as a role does (attitudes `F-WRK-3`).

- **Proposer** (EXP-02): a tool-less C5 `role-turn` per turn on a round item
  (below); the round holds the answer for confirmation. Its prompt has the
  question, the target and, for a link, its source and target, but not the
  path from the target to the root. The link prompt forbids disputing its
  source (F-EXP-5). Positions are root claims keyed by their question; other
  claims keep their shared text key.
- **Sorter** (EXP-03, EXP-04) sorts a round in one request, on its own agent
  profile (`sorter`). *Add* raises claim and edge in the proposer's voice;
  *duplicate* notes the proposer; *replace*, *merge* re-raise new text on
  agent-only nodes; *refine* is a private note; *other side* flips polarity;
  *undercut* attacks the edge; *drop* is remembered when the creator
  confirms the round draft. Saturation per side and the re-ask of a con
  against a node a judge put at ≥ 0.8 are not designed yet (below).
- **Judge** (CRED-01, CRED-02; default profile Jev, TypeSafe System One)
  gives impressions as assessments, with the participant's consent: a
  claim alone with the question, an edge as if its source were true. Each
  live Jev verdict uses deliberation’s capability voice with checked
  provenance; answers are cached per (judge, node, model).
- **Extractor** (`demo/dialogue` stages 1 to 8): JSONL or "Name: text";
  transcript id = SHA-256 of canonical JSON turns (the allowlist has no
  BLAKE3 or CBOR crate); segments split on sentence ends.
  Rules: "X because Y" is support Y → X; "I disagree that X because Y" and "I disagree with X because Y" are attack Y → X; "I disagree that X" a stance near
  0. Agent answers are validated, recorded in the cassette under
  an idempotent C5 key of transcript id and extractor version, replayed. The extractor responds with `{"items":[{"turn":1,"claim":"...","because":"...","stance":800}]}`; invalid items carry a rejection reason. Stances fold per (speaker,
  claim), latest turn. `prov`: transcript, turn and speaker; the source record holds a quote of at most 280 bytes only with consent.
- **Facilitator** takes `ask`: a `suggest` to P, never a stance.

**Exploration plan** (F-EXP-6, F-EXP-7, F-SHW-D5). Under the lens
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
default budget of one round, the root's round is the only one.

**Rounds** (F-EXP-1, F-EXP-3 to F-EXP-5, F-EXP-9, F-ROL-1). The
creator's `roles` name the proposers (`proposer`, `proposer-2`) and the
`sorter`; each name is also its agent profile, and each is declared as a
C1 role on deliberation's round items: `proposer-round`,
`proposer-2-round`, `sorter-round`, item and worklist kind
`deliberation.worklist`, output kind `deliberation.raise`.
`open` and `govern` declare them; the owner enables them in Attitudes.
A turn runs on the participant's C5 allowance for the same profile. A round
on a node gives each governed proposer a turn, in the order of `roles`. Each
turn is a new round item: a C1 subject of kind `deliberation.worklist`,
title `<profile> round <n>`, body a compact JSON object with sorted keys:
`role` (`proposer`), `question` (the question's text), `target` (a claim:
`kind`, `text`; an edge: `kind`, `polarity`, `source` and `target` texts),
`ask` (the claim ask, or the link ask: why the link holds or fails as if
its source were true, never whether the source is true), `earlier` (the
proposals of the earlier turns of this round: `by`, `polarity`, `text`) and
`rejected` (the texts dropped for this node before). A proposer answers
`{"proposals":[{"text","polarity"}]}`, one to six in canonical form (a
single `{"text","polarity"}` is read as one). Then, when `roles`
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
`drop` remembers the canonical text for the node. These outcomes are kept
as a draft until the creator confirms. **Replace and merge are
guarded** (F-EXP-4): a claim that a person raised (a raise in its C1 history
without a role result) or took a stance on (a stance or draft in a voice
that is not `agent:`), or a root, is never touched; the proposal is added
instead, noted "kept: a person raised or took a stance on it". Each
proposal's outcome is stored per node and read through `proposals`. A turn
or the sorter that fails three times is skipped and shown as
`<governed role> skipped:` (`proposer skipped:`, `proposer-2 skipped:`,
`sorter skipped:`), and the round goes on (F-EXP-8); the skipped turn is not
asked again in that round, and there is no retry control. When the recorded
root lands, each proposer's skip is cleared; a disabled
role waits. **Pause and stop** (F-DEL-4) cancel the queued rounds
and keep the question's timer only while a round is in flight; that round's
turns, sorting and writes finish, a failed step is not retried, and then
nothing more is added (a stopped question schedules no further tick).
The recorded demo's single proposal on the root lands through
`proposer-claim`.

Starting values (`demo/deliberate/CALIBRATION.md`, to measure again):
saturation 0.22, `voi-eps` 0.01, decay 0.5, 60 claims, 3 readings or 5 positions.

## 5. Interface and needs

Realises: F-USE-*, F-DEL-1, F-DEL-6, F-JDG-1, F-TRN-1, F-TRN-5, F-TRN-6, F-PAG-6, F-PAG-7

`mods:deliberation@0.2.0/api` is C4. Every callable function is async. All
checked operations return `result<T, string>`; errors name the failed
validation, access or dependency cause. Calls and records may be added; the
signatures below do not change. `governance-record` contains the saved
`budget`, `roles`, `judges` and `muted` lists for one question; an unknown
question returns `unknown_question`.

```wit
list: async func(space: string) -> result<list<deliberation-record>, string>;
open: async func(space: string, subject: option<string>, question: option<string>, positions: list<string>) -> result<string, string>;
open-readings: async func(space: string, subject: option<string>, question: option<string>, readings: list<string>) -> result<string, string>;
govern: async func(space: string, question: string, budget: option<budget>, roles: option<list<string>>, judges: option<list<string>>, muted: option<list<string>>) -> result<_, string>;
governance: async func(space: string, question: string) -> result<governance-record, string>;
pause: async func(space: string, question: string) -> result<_, string>;
resume: async func(space: string, question: string) -> result<_, string>;
stop: async func(space: string, question: string) -> result<_, string>;
archive: async func(space: string, question: string) -> result<_, string>;
map: async func(space: string, question: string, lens: lens) -> result<map-view, string>;
answer: async func(space: string, question: string, lens: lens, semantics: option<string>) -> result<list<root-credence>, string>;
cruxes: async func(space: string, question: string, lens: lens) -> result<list<crux>, string>;
worklist: async func(space: string, question: string, lens: lens) -> result<list<work-item>, string>;
inspect: async func(space: string, node: string, lens: lens) -> result<node-detail, string>;
inspect-question: async func(space: string, question: string, node: string, lens: lens) -> result<node-detail, string>;
raise-claim: async func(space: string, question: string, text: string, target: option<string>, polarity: option<polarity>, mode: write-mode) -> result<string, string>;
raise-edge: async func(space: string, question: string, polarity: polarity, source: string, target: string, mode: write-mode) -> result<string, string>;
stance: async func(space: string, node: string, per-mille: u16, basis: basis-kind, mode: write-mode) -> result<string, string>;
retract: async func(space: string, node: string, kind: string, mode: write-mode) -> result<_, string>;
impression: async func(space: string, question: string, node: string, per-mille: option<u16>, model: string) -> result<string, string>;
claim-id: async func(text: string) -> string;
demo-item: async func(space: string, node: string) -> result<string, string>;
run-demo: async func(space: string) -> result<string, string>;
```

Exploration (TECHNICAL 3, section 4 exploration plan):

```wit
enum steer-mode { auto, expand, stop }
record node-sway { node: string, root: string, voi: f64, if-true: u16, if-false: u16 }
record queue-item { node: string, voi: f64, rounds: u32, priority: f64, steer: steer-mode }
record exploration-record { state: string, now: option<string>, next: option<string>, queue: list<queue-item>, stopped: option<string>, claims-used: u32, rounds-used: u32, budget: budget, threshold: f64 }
sways: async func(space: string, question: string, lens: lens) -> result<list<node-sway>, string>;
exploration: async func(space: string, question: string) -> result<exploration-record, string>;
steer: async func(space: string, question: string, node: string, mode: steer-mode) -> result<_, string>;
```

The semantics catalog (TECHNICAL 2, Catalog; `answer` takes a named layer):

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

Rounds (section 4, rounds):

```wit
record proposal-record { round: u32, proposer: string, text: string, polarity: polarity, outcome: string, node: option<string>, note: string }
proposals: async func(space: string, question: string, node: string) -> result<list<proposal-record>, string>;
```

`proposals` lists what each proposal of the rounds on `node` became, oldest
first: `node` is the node it added, flipped, undercut with, replaced or merged
into, or the existing node it duplicates or refines; none for `drop`.

`round-progress` returns the durable run state, issues and only the
creator's pending role drafts. A judge waiting for its C1 role appears as a
`waiting` step named `judge [node]`, with no failure; other judge issues are
failed steps. `confirm-round-draft` checks the creator and
applies one draft to C1 before recording its confirmed outcome.
`dismiss-round-draft` checks the creator and durably drops one pending draft,
so a refused confirmation can be removed without publishing its claim.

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
plural names and optional lists so roles and judges can be added
compatibly. `roles` accepts `proposer`, `proposer-2` and
`sorter` (a repeat is `duplicate_role`), and `judges` the C8 Jev
provider and outside callers (below); other entries are refused with their cause.
`answer` accepts absent semantics or `dfquad-1` for the default; `wlo`, `jnb`, `woe`, `glo`, `euler`, `qe` and `mlp` return named root semantics readings on acyclic maps. Other names are refused with `unsupported_semantics`; a cyclic map returns `semantics_unavailable` for a named catalog layer. `research` returns the eight semantics readings, consensus and spread for every active node under the same lens, with absent catalog semantics readings on cycles.
C4 refusals reach MCP as bare codes; the next steps are the page's.

A `lens` names `voices` (people, agents, both), `basis` (opinion, assessment,
both), and dropped authors or voices. `map-view` names each claim and edge,
with an edge's source, target and polarity, per-mille credence and settled
flag. `node-detail` includes the base, arguments with weights and current
C1 raises, stances and impressions with author, voice, basis, state and provenance.
Raises are for VoiceMark attribution and retraction controls, not percentages.
C1 has no history read, so `inspect` returns current entries only, and the
page says so. The map uses `inspect-question` so detail applies that question's judges and mutes; the legacy unscoped `inspect` shows only impressions allowed by every question containing the node.
For a relay shown by unscoped `inspect` across several questions, resolved provenance uses `participant:multiple-questions`, which the page labels as participants in multiple questions. New direct C4 raises record `question:<id>` in provenance; the page marks a raise from another question only when that id differs from the selected question. New page raises share the person's self voice, so a later raise of the same claim from another question replaces the earlier self raise and its `question:` id. Earlier page raises retain their agent voice and raiser. Older and other raises without this field have no cross-question marker.
Transcript-only detail shows the node's raises and stances with provenance, but no impressions.
`root-credence` gives per-mille,
semantics and settled. `crux` gives VoI and sway as finite floats, top three
ordered by descending VoI then node id. `work-item` names crux, stance,
impression, confirm and failure needs; a `crux` item appears only
while the reader has no stance on it (voice `self`, stated or draft) and a
`stance` item only while the node has no person's stance (any voice not
`agent:`).

`write-mode` is `own` or `draft`. In a local space, the authenticated host caller identity `page`, with `own` on a direct page operation, uses C1 `state-as` and `retract-as` with voice `self`. Its stance replaces the person's current stance and moves the answer and cruxes at once. Its raise has the person as raiser and gives no stance. A page `own` retract can also remove a current older agent-voice raise whose source records a direct page raise; that older-voice path never removes a role or transcript raise, and an absent page raise returns `page_raise_not_found`. In shared spaces, a page `own` stance keeps the old draft path and a page raise keeps the old agent-statement refusal. Other callers' `own` writes stay in the capability's agent voice; their `draft` writes stay pending for confirmation. Only a new direct page raise refused with `self_state_not_granted` loses its visible mapping; every other error and caller keeps the mapping and the original error. Existing page drafts remain pending. Callers cannot name an
arbitrary author or role voice. The
caller is in C1 provenance. A role's identity and voice are supplied by C1's
role mechanism. An edge is a subject whose source or target may be another
edge. `raise-claim` either has both target and polarity or neither. Raising
never gives a stance. A stance is 0–1000; an impression is an assessment.
`retract` with `mode: own` clears the person's self voice only for the authenticated page caller; for other callers it clears deliberation's agent voice. The page puts Retract beside the person's current stance. Old drafts retain their Drop link to Attitudes. `stance-target` remains available for a caller to open Attitudes' current stance view.
Only the direct C4 `raise-claim`, `raise-edge`, `stance` and `retract` exports select that page path. An import or draft confirmation called from the page remains an extractor or role action. Not protected: Attitudes takes deliberation's word that these direct calls came from the person's page action; it cannot verify the UI action itself.

The world imports C1 API, C5 sessions, C7 timers and timer sink,
C8 judge, and host state and caller; it exports `api`, timer sink and
`watane:workflow/workflow@0.1.0`. The
page and other callers use this same interface. `changed(space, question)`
notifies readers to re-read checked calls. Watane's `Call { interface, provider }` grant controls C8 and
can be withdrawn. A refusal is shown as "judge not available", not made into
a verdict. Deliberation holds no Jev key, account or origin. Its durable C7
timers start exploration while the page is closed and recover unfinished
workflows; judge and role steps are awaited workflow steps. Each failed step
gets at most three attempts in all, except that `role_disabled` does not
consume an attempt for a proposer step or a judge's C1 impression relay.
When either role is disabled, its next attempt is scheduled after one minute
without consuming its failure budget or a question round. Enabling the role
later lets the same question explore or receive its judge impression; other
failures remain capped at three attempts. An exploring question with its
proposer or judge role off retries C1 once per minute while the durable run
is active. The wait ends when the role is enabled or the run reaches its
1,000-step limit, at most about 16.7 hours from the start of that run. A newly
enabled role may take about one minute to be noticed. Retries can occur
sooner than their per-row backoff when another job schedules an earlier tick.
Accepted limit S614 AR1.1: after the run reaches its step limit, enabling
the role records nothing until a creator change starts a new run. Accepted
limit S614 AR1.2: each judge retry asks C8 before C1 checks the role; after
C8's retention ends, that re-ask may be charged again. In an older store,
judge rows already capped stay capped; an old pre-round proposer row marked
failed is reopened as a fresh round with its attempts reset.
A node capped after repeated judge failures other than `role_disabled` is not re-asked automatically
when a C8 grant arrives later; there is no retry control. A `changed`
handler asks C1 `api.changed-spaces` with its opaque marker in deliberation
host state (attitudes store TECHNICAL 7, C1-SP). Its notification path reads
a per-space question-id index in host state, saved when a question is opened,
so a scoped event does not decode other spaces' questions. Index keys use a
bounded digest for long space names. Each index value names its space, so a
digest collision is treated as a missing index. An older home fills a missing
index on its first walk; an empty space gets an empty index after its first
selected walk, avoiding another identity-store decode. The handler notifies C4
readers only for questions in the readable spaces C1 names. Here readable
means at least one declared and approved C1 read kind, as in C1-SP. C1's
`reread-all` names all currently readable spaces and causes one full walk;
a missing, malformed or stale marker has the same result. The marker advances
only after every selected notification has been sent. If the checked read
fails, the handler walks locally known spaces but checks each declared kind
through C1 before emitting. One failed space does not stop later spaces; a
failed walk leaves the marker in place for the next event. A newly opened
question gets a direct C4 event after its identity and index commit, also
when later round setup fails, because C1's bare event can arrive before that
commit. The handler does not inspect the event's `from` or `interface`
fields; those fields carry no authority and cannot select data to read.

Known limits: a `changed` walk notifying more than 256 questions in one call
is dropped by the host's outbox limit (R1.1, accepted by the deputy). A C1-SP
marker may exceed the host's 4 MiB state value limit with very many long
readable space names; C1 owns its format. Revoked spaces' question index keys
are not deleted, although the identity store already retains those IDs
(R1.2, accepted by the deputy). "Never miss a change" also depends on Watane
dropping a conflicted frame's events and delivering one emitter's events one
at a time; parallel delivery could race two handlers on the marker (R2.1,
accepted by the deputy).
For host-initiated timer calls, `caller:` in raise provenance records the
deliberation capability identity, since the host is not a participant.
C1's 0.2.0 API has no `run-role` or `complete-role`: deliberation awaits C5
directly and keeps its output as a private draft until confirmation.
The resulting confirmed claim and edge
subjects are raised by deliberation in its capability voice; provenance
links the role result; C1 offers no other voice for new subjects. C8 verdicts are relayed as assessments in Jev's labelled judge voice, with
a digest of the C8 request id in C1 provenance; old direct-voice verdicts still read.
Every owned C1 kind, role, voice, source and declaration is scoped to the
installed identity returned by host `caller.self-identity`. A failed read
refuses the dependent call. The immediate `caller.identity` continues to name
who invoked a call; it does not choose deliberation's owner. The page reads
the installed name through C4 `identity` for voice and provenance labels.
The recorded demo binds only its owner and owned kind fields to that name;
its answers and other fields stay byte-identical. Under `local/deliberation`
the names remain unchanged, so existing local homes and public IDs read on.
There is no migration between local and published installations.
`open` accepts a typed question, or an external subject only when its kind
has a participant-approved C1 read grant for deliberation. The page accepts
subject IDs only through C1's checked read of approved kinds; its
known-subject list contains previously opened subjects. The page's personal
stance is drafted and confirmed on attitudes' page, because C1 cannot check
the originating participant through an interaction signature. A C4 caller
can add a well-formed external kind to declared reads before C1 verifies the
subject. C1 still requires a separate participant approval, so declaration
alone grants no read. Malformed kinds are refused without being stored, and
invalid kinds left in a store are removed before retry.

If C1 role declaration fails after `open` creates its question subject, that
question can remain without governance; a later open returns the existing
id. The owner must resolve the declaration failure before retrying through a
fresh question.

`demo-item` remains available for an owner to inspect a C4-owned claim's
physical C1 ID. `run-demo(space)` starts the
shipped question from the page or another C4 caller. It creates its subjects
without live attitudes, declares the proposer and demo judge roles, then
replays their shipped answers through C1 `api.replay` as deliberation. After
both recorded results exist, it materializes the proposal and opens the live
map. A retry reuses the question and skips recorded answers already present;
it never replays over a live attitude. C1's replay gate is unchanged.
First use needs Attitudes grants and enabled roles for the selected demo
space. A refusal names the needed action there. After a grant the viewer
clicks Start offline preview again in the preview space, or Explore live
again in `demo` for a typed question. `run-demo` is the recorded offline
preview. The typed live demo on the page delivers F-PAG-6 by composing
`open` and `govern` with two proposer roles, Jev and a small budget.
`run-demo` can also replay into any approved empty space with roles enabled;
C1 refuses a space with live attitudes and stamps replay entries recorded.

Transcripts: `import-transcript`, `transcripts`, `transcript-nodes`, `utterances` and `stance-target` are C4 calls. An import accepts JSONL `speaker`/`text` objects or `Name: text`, a mapping of every speaker to `self` or `nobody`, quote and agent consent. It keeps lines and rejected items in host state. A self-mapped claim and stance are C1 drafts. A nobody-mapped claim and edge are C1 raises in the extractor attribution; a nobody stance is rejected. An agent request uses C5 sessions with profile `extractor` only on consent, keyed by transcript id, extractor version and retry attempt; a pending session is polled on another import call, and a failed session frees the next attempt. The page shows claim text separately from a verbatim quote, which is stored only with quote consent. A completed transcript caches the first mapping and both consent choices. Reimport with a different mapping or agent consent is refused with `transcript_mapping_changed` or `transcript_agent_consent_changed`. Changing quote consent is refused with `transcript_quote_consent_changed`; withdrawal also erases every stored quote before the refusal, so `transcripts` and `utterances` no longer return one. Repeating the same import reads its record and does not ask C5 again. `stance-target` gives the physical C1 subject and stance kind for Attitudes' linked current-attitude view, where the participant can retract it. `transcript-nodes` lists imported node ids and titles for the page's selectors. A transcript node can be inspected and stanced before it reaches a root; it has a neutral 500 detail until it is linked. Connecting it to a root makes it appear in the argument map (section 1, F-MAP-3).

All transcripts in all spaces share one `deliberation-transcripts-v1`
host-state blob, rewritten on each import; a per-transcript key is needed if
the number of large transcripts grows.

**`impression`** (F-JDG-1, F-USE-1): a C4 caller whose authenticated
`caller:<identity>` the creator placed in the question's `judges` gives an
impression on a node of that question's map; `none` is "outside my knowledge"
and is stored as 500. The assessment uses C1 `relay-role-labelled` on the
node's physical subject, with its claim or edge judge role and the caller's
derived label. C1 stamps `relay:<request>` provenance; the C4 read resolves the judge
label against the question’s enabled caller identities and supplies the
participant label from its governance. Older direct-voice impressions keep
their original source.
It refuses `judge_not_enabled`, `impression_out_of_range`, `invalid_model`,
`node_not_in_question`, or the C1 role or grant error. `govern` accepts `jev`
and `caller:<identity>` judges, each once. An impression contributes only while
its judge is enabled. Switching off a judge hides its impressions; enabling
it again restores them. Muting a labelled voice drops only that judge's
contribution and detail. A legacy direct-voice impression remains readable.
An impression is not retracted through C4.

`take`, framing and further semantics catalog calls can be added
compatibly. Needs: N1 C1 subject types, kinds and aggregate source; N2 C5
tool-less sessions under a participant-enabled C1 role; N3 C8 judge through
a withdrawable Watane Call grant, with the C8 fake or scripted Jev for
tests; N4 C7 durable timers for jobs while the page is closed; N5 Watane
mod-to-mod interface linking for C4.

## 6. Page

Realises: F-PAG-*

The page is built from the foundation's kit (foundation TECHNICAL section
6) and calls only `deliberation.wit`, so it proves the interface does all
it claims (attitudes `F-APP-5`).
Its lens control uses the kit's styling and the three C4 voice choices. The newer kit also offers `people-first`, which C4 does not define; this page does not offer that choice.

- **Management.** The deliberation list (F-PAG-1), the open form on a typed
  question or a subject picker over the space (F-PAG-2), governance for
  the creator (F-PAG-3), and the kit's attitude table under each node
  (F-PAG-4).
  The form reads each selected question's saved budget, roles, judges and
  muted lists through the additive C4 `governance` call. Its Open budget is
  separate. A typed list replaces the saved list; an explicit clear removes
  it. Save sends no budget when neither budget box was edited, so an
  untouched budget stays as saved, even after a failed re-read. Save is
  disabled while a governance read is in flight; edited fields stay editable.
  A late read from a previous question cannot change the selected form.
- **The map.** Claims as cards, edges as their own small cards on the
  connector, so an edge can be raised against (F-SHW-D1); credence bars and
  the answer from `map` and `answer`, animated from the previous value.
  A take-back of a raise compares the page's map before and after the write.
  Claims no longer reachable are named in a status line (first two names and
  a count for more), with a control to revisit each claim's last visible
  stance and a link to its current stance in Attitudes. The line says the person's stances are kept; this does not put the
  claim back in the map (F-MAP-3). An open detail keeps its DOM, scroll,
  focus and slider through C4 change events; its reading is updated in place.
  It closes on explicit close, question or space change, or disappearance.
  The shared kit shows a question's subject ID behind the "Question subject
  ID" disclosure in the management list. It can be copied into the approved
  subject field; it is not an issue or refusal.
- **What to look at next.** The worklist sits beside the map (above
  it at phone width) and is always visible: cruxes without your stance,
  claims without a person's stance and your unconfirmed drafts, each with its
  action taken in place (a stance item opens a stance control inside the
  worklist; a draft links to Attitudes) (attitudes `F-SHW-5`, F-WLS-1). Each node shows
  its sway on hover or focus: the answer if it is true and if it is false,
  with an arrow for the direction (F-SHW-D4). The exploration panel shows the
  "now" line (the round in flight, or the next node), the queue with Auto,
  Expand and Stop per node for the creator, why exploration stopped and the
  budget used (F-SHW-D5, F-EXP-7, F-DEL-3).
- **What proposals became** (F-EXP-3). A node's detail lists each
  proposal of the rounds on it, from `proposals`: the proposer in words
  ("Proposer 2"), for or against, its text, the outcome in words (added,
  duplicate of, replaced, merged into, refined, added on the other side,
  undercuts, dropped), a link to the node it made or names, and the note.
  The list loads when the node opens. A response is kept when its node is
  the open one, so opening A, then B, then A again quickly can show the first
  A response if it arrives after the second; opening the node again corrects
  it (accepted, Decisions).
- **What moved** (F-SHW-D1, attitudes `F-SHW-2`). A node that arrives after the
  first read lands with a short motion and a "New" mark; a node whose
  credence moved by 10 points or more keeps a "Moved" mark with the change
  for eight seconds; the answer and each node's percentage glide through the
  kit's `AggregateValue`. Under reduced motion nothing moves; the marks stay,
  as text.
- **Demo seed, offline preview.** The page calls `run-demo` once to open the
  shipped shade-tree question in a separate `demo-preview` space by default;
  the viewer can choose another empty preview space.
  `ui-src/public/demo/cassette.json` and `judge.json` pin the proposer and
  judge answers used by that operation. C1 stamps each as recorded;
  deliberation then materializes the argument, and the page opens its map. A
  role refusal in an empty preview space leaves an opened question listable
  and paused with zero rounds used: it schedules no proposer or judge tick.
  A refusal for any reason (`live_attitudes_present` among them) in a space
  that already holds another question or live deliberation attitudes opens
  no preview question. Once grants and roles are ready, a successful retry
  resumes that question. The offline preview does not deliver F-PAG-6. The
  typed live demo calls `open` in `demo` on the viewer's question, then
  `govern` with `proposer`, `proposer-2`, `jev`, one round and four claims;
  the map's Exploration and failure lines show the live status (F-PAG-6,
  attitudes `F-SHW-1`). A stance on deliberation's own page counts immediately
  and moves the answer. First-use grants and role enablement are needed as
  section 5 says.
- **Live.** The page re-reads on Watane's `event`/`changed` with matching
  `args`, and on a bare reconnect `changed`. Timer ticks may emit `changed`
  even when no entry was written, causing extra re-reads. The page coalesces
  changed events into one refresh at a time and reads answers and node details
  in batches of eight to stay below the host's 32 page calls per socket.
  A stance success note survives `changed` events and clears only on the person's next action or question change.
  C1 marks every
  confirmed draft `agent-assisted:`. Earlier page drafts and agent drafts still carry their old voices and confirmation labels.

The Chromium layout check (`ui-src/scripts/layout.mjs`, `.github/workflows/layout-ci.yml`) runs at 375 and 1280 px. It measures nested argument widths, the two-line crux clamp, transcript clipping, the selected-line frame and reduced motion. Its markup is a hand-written fixture using the page's CSS; the check also applies a bad frame and clipped transcript mutation to prove those measurements fail.

## 7. Open questions

Realises: –  the questions the human answers or a later change settles.

- **Q1 Same claim, other words.** "Is the same" merges per reader and
  breaks attitudes `F-AGG-1`; support both ways keeps it. Meanwhile the
  extractor reuses existing claim text.
- **Q2 Others' text to a judge** (Later: several people). A judge sends other
  members' claims to its host, such as Jev's, which they did not choose. Ask
  each per space, or accept while spaces are public? A privacy check: the
  human decides.
- **Q3 Quotes and suggestions** (Later: several people). Quote only speakers
  who confirmed, and send "Bob said X" only to Bob until private channels?
  The human decides.
- **Q4 Stances from words.** How sure before "I think X" is a drafted stance?
- **Q5 Agents ahead.** How many unread agent nodes before exploration waits?
- **Known limit (S630 R1.2).** Confirming a pending page draft in Attitudes when a direct page stance exists on the same node can replace that stance. C4 entries expose no time or order, so the page warns of replacement without claiming which entry is older; C1 confirmation has no compare-with-current guard.
- **Known limit (S630 R2.2, retract).** A competing raise can land between the page's current-entry check and retract, so the retract can remove that newer raise.
- **Known limit (S630 R2.2, cleanup).** A competing raise can reuse a newly allocated mapping before a refused page raise forgets it; that mapping can then be removed.
- **Known limit (S631 AR1.1).** A claim that left through someone else's concurrent change since the page's last map read can be named in the notice after this person's take-back.

## 8. Readings as roots

Realises: F-DEL-6

`api.open-readings(space, subject, question, readings)` adds a C4 entry point without changing `open`. It accepts one, two or three readings. Reading ids use the question-scoped position key and remain claim subjects, so the existing map, answer, research, crux, sway and exploration paths consume them as roots. The page's map labels each answer value with its root title; the list card shows the values in root order, unlabelled. A question opened again keeps its first roots and framing: opening it again with no roots, or with roots of its own framing, returns it unchanged (the new roots are ignored); positions on a question opened with readings, or readings on one opened with positions or with no roots, are refused with `mixed_positions_and_readings`.

## Decisions

Realises: –  the rules in force with their reasons.

| Rule in force | Reason | Cost to undo |
|---|---|---|
| A quit between allocating a C1 subject and committing its local public-to-physical mapping can leave an unreachable C1 subject, and a retried confirmation may allocate another. | The gap is narrow and closing it needs C1 to allocate and record the mapping in one write. | An idempotent C1 allocation keyed by the draft receipt. |
| An older page raise with the same text can replace the extractor's raise; new page raises use self and keep the extractor's agent raise alongside. | Older raises used the capability voice and retain that attribution. | Migrating old raises to self would change what the person said. |
| After a proposer role is enabled on an open question, the old off line may stay about 40 seconds until pickup. | C4 `api.map` exposes no pending-role state to tell waiting from pickup. | A pending-role field in `map`. |
| If one caller creates a paused preview and another caller retries it, creator authorization refuses the retry with `not_creator`; use a new empty preview space. | Only the creator governs a question. | A preview owned by the space, not the caller. |
| A role-refused preview can add a paused question in a space whose only live attitudes come from another capability. | C1 `replay` checks roles before live attitudes, and deliberation reads no other capability. | The check order in attitudes C1. |
| Opening node A, then B, then A again quickly can show the first A response if it arrives after the second. | It needs rapid repeated navigation and an out-of-order reply; opening the node again corrects it. | A request token per open. |
| At 1280 px the page's transcript box can extend below the sticky side panel's visible bottom; its text stays reachable by scrolling that panel. | A layout fix needs a real-length transcript in the browser fixture. | Fix the side panel height and assert the box stays in view. |
| `scripts/c4_contracts.py` writes `../attitudes/.watane-dev.json` for the run and restores it in `finally`; a killed local run can leave that sibling modified. | The contract run needs the sibling's preview config; CI runners are disposable. | A config path the sibling reads from the environment. |
| Issues stored in the older `judge not available: X` form are not cleared by the per-node issue cleanup; judge rows already capped in an older store stay capped, while an old pre-round proposer row marked failed reopens as a fresh round with attempts reset. | No space holds real data yet, so stored data is not upgraded. | A migration of stored issues and judge rows. |
| A position key change needs no migration. | No space holds real data yet. | A migration once spaces hold data. |

## Not designed yet

- Sorter saturation per side, and the re-ask of a con against a node a judge put at ≥ 0.8 (dispute, undercut, or drop) (EXP-04): not designed yet; the slice that builds them designs them.
