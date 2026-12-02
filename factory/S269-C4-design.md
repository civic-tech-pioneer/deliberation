# S269 C4 public interface proposal (deputy ruling requested)

Status: proposed. This document fixes the intended public shape before any
implementation of `wit/deliberation.wit` or code that uses it. The source of
truth for the behavior remains `design/VISION.md`, `design/FUNCTIONAL.md` and
`design/TECHNICAL.md`, in that order. C4 is a public contract with triage.

## Decision requested

Approve **A**, the narrow S269 interface below, or choose **B**, the entire
future interface in TECHNICAL 5 now. A is recommended. It keeps C4's agreed
`open`, `answer`, `cruxes`, `raise-claim`, `raise-edge`, `stance`, and `changed`
names, while adding only the reads and governance needed by S269's page.
Adding later operations is compatible. Undoing A after triage consumes it
requires a coordinated WIT version bump. B would force placeholder meanings
for transcripts, drafts, worklist claims and semantics before those steps are
built, and changing one would likewise require a version bump.

## Proposed WIT shape (A)

`package mods:deliberation@0.1.0; interface api` exports checked operations,
each returning `result<..., string>` as in C1. `world deliberation` exports
`api` and `watane:host/timer-sink@0.1.0`, imports
`mods:attitudes/api@0.1.0`, `mods:attitudes/changes@0.1.0`,
`watane:host/state@0.1.0`, `watane:host/caller@0.1.0`,
`watane:host/timers@0.1.0`, `mods:agent/sessions@0.1.0`, and
`mods:system-one/judge@0.1.0`. A page event is `changed(space, question)`;
if Watane's event mechanism cannot convey both, the event is notification
only and the page re-reads through checked calls, like C1.

Common types: `lens` has `voices` (`people`, `agents`, `both`), `basis`
(`opinion`, `assessment`, `both`), and `dropped: list<string>` of author or
voice identities. `node-id`, `question-id`, `space` and `caller` are strings.
`as` is `own` or `draft`; `draft` never writes a confirmed personal
attitude. A caller cannot supply an arbitrary author or role voice: C1
stamps the origin and the role completion mechanism supplies the role voice.

* `list(space) -> result<list<deliberation>, string>`: id, subject, title,
  roots, creator, state and budget. `open(space, subject: option<string>,
  question: option<string>, positions: list<string>) -> result<string,string>`:
  exactly one of subject or question; same subject in a space returns the
  same question id. Typed question is made into a claim subject first.
* `govern(space, question, budget: option<budget>, proposer:
  option<string>, judge: bool, muted: list<string>) -> result<_,string>`;
  `pause`, `resume`, `stop`, `archive` take `(space, question)` and are
  creator checked. The proposer is an attitudes role profile. Judge is the
  C8 Jev provider; the Call grant is separately withdrawable.
* `map(space, question, lens) -> result<map-view,string>` has node id,
  text, kind, polarity, source and target for edges, credence (per mille),
  settled, and raised status. `answer(space, question, lens,
  semantics: option<string>) -> result<list<root-credence>,string>` returns
  per-mille credence, semantics `dfquad-1`, and settled per root.
  `cruxes(space, question, lens) -> result<list<crux>,string>` returns the
  top three node ids, VoI and sway as finite `f64` values, ordered by VoI
  descending then id. `worklist(space, question, lens)` returns stance,
  impression and crux items needed by this slice.
* `inspect(space, node, lens) -> result<node-detail,string>` returns base,
  credence, settled, each current stance and impression with C1 author,
  voice, basis, state and provenance, and each argument with source, edge,
  polarity and weight. History is obtained from C1 if available; otherwise
  the page explicitly shows current entries only until the history contract
  exists. This is a gap to settle before the page brief is final.
* `raise-claim(space, question, text, target: option<string>,
  polarity: option<polarity>, as: write-mode) -> result<string,string>`;
  target and polarity appear together or neither. `raise-edge(space,
  question, polarity, source, target, as) -> result<string,string>`;
  both return the canonical node id. `stance(space, node, per-mille: u16,
  basis: basis-kind, as: write-mode) -> result<string,string>`; per-mille
  must be 0..1000. `retract(space, node, kind, as)` retracts only the
  caller's own entry. `claim-id(text) -> string` is pure.

The provider import is the C8 WIT exactly as on system-one main: request
id, claim, basis items; `start`, `poll`, `cancel`. Refusals from Watane's
Call grant are shown as such, never mapped to a judge verdict. No Jev
account, origin or key exists in deliberation. Attitudes owns the proposer
role registration, enablement, tool-less C5 session and role voice. The
judge's answer becomes an assessment in its own labelled agent voice;
deliberation does not impersonate a person. The judge call is a capability
call; it is not an attitudes `run-role` session.

## Dependency and test seams

Copy attitudes-agg source and verify it against the pinned attitudes main
commit. Use C1's checked grants and subject/attitude API. Timer firings
advance proposer and judge jobs while the app runs without the page. Test
the proposer against agentic-harness P12 mock; test C8 against its fake and
the Jev mod with Watane's scripted judge. `watane-dev` contracts cover
idempotent open, canonical identity, edge-on-edge DF-QuAD, lenses, cycles,
VoI top three and sway, refusal and timer recovery. The demo cassette runs
only in an attitudes demo space with `recorded` provenance.

## Task cut after ruling (16 tasks)

1. WIT contract and conformance fixtures (C4).
2. Mod skeleton, grants, copied WIT dependencies and gate.
3. C1 declaration, subject identity and idempotent open.
4. Raise claims, edges and stances through C1; retract.
5. Attitudes aggregate copy, version check and lens mapping.
6. DF-QuAD map solver, cycles and golden tests.
7. Answer aggregate and judge versus arguments signal.
8. VoI, sway and crux aggregate with worklist.
9. Governance, persistence and timer scheduling.
10. Proposer role via attitudes and C5 mock; one round.
11. C8 judge start, poll, refusal and assessment persistence.
12. Contract tests of fake and real Jev on scripted judge.
13. Page shell, kit, list and open/govern flows.
14. Live map, answer, lenses, inspect, raise and stance flows.
15. Seed and cassette preview with no plan or key.
16. Whole suite, gate, dependency contract runs and PR report.

This is 16 tasks; the 20-task split rule does not trigger. Briefs will be
fixed against the deputy's interface ruling before implementation. No task
that depends on C4 starts before that ruling.
