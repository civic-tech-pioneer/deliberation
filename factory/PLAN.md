# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

### S309: the deliberation page at parity with the design comparison (builder codex)

Sketched 2026-12-03 06:25 UTC by Deputy Rock. Parity lane: the collective-stack stories ST1 to ST4 and ST6 are done, and ST5, ST7 and later wait on the human. Builder codex (rule 3: S307 codex, S308 claude), reviewer claude. Precedents: rating S291, ranking S301. spec-check was not rerun: the design last changed in S303 r2 (4f62d36), whose review read it against the code, and this slice adds no rule. It builds rules already written: F-SHW-D1, F-CRD-5, F-PAG-5, F-PAG-6, and attitudes F-SHW-1 to F-SHW-8.

Story: Bo opens a question in dark mode on his phone. He starts it with one click, and watches the map grow. Each new argument lands with a short motion, pros and cons stand apart under their claim, ranked by weight, and he sees who raised each node. He opens a node to see every stance and impression on it as a number. He takes the next item from the worklist on the page, and he clears his stance or retracts a node he raised. From the feature-by-feature comparison with ComputeNet's agora and deliberate demos (2026-12-02): issues #25 to #31 and #33.

Outcomes (a user-sim checks each on the real programs: deliberation, attitudes, the agentic-harness mock and the C8 judge fake):
1. The page follows the system theme. The kit copy matches attitudes main (Drift, light and dark), the page's CSS uses only `--kit-*` tokens, both schemes pass the kit's contrast test, and nothing moves under reduced motion (#25).
2. Each claim shows its support and attack arguments apart, ranked by weight, with replies nested in place. A new node lands with a short motion, a large mover stays marked for a while, and each node shows who raised it with `VoiceMark`, not by colour alone (#29, #30, #31; F-SHW-D1).
3. A node's detail lists every stance and impression on it as a percentage, naming nodes by their text, not their id (#26). A person can set or clear their stance with a slider there, and retract a node they raised (#27).
4. The worklist is on the page. Cruxes without the person's stance, claims without stances and unconfirmed drafts are always visible, each with an action that does it (#28).
5. One click on the page starts a demo question in a demo space, replayed through attitudes P15 (the capability replays its own cassette), and shows the live map with no trip to the Attitudes page and no ids to copy (#33). The proposer-off and session-refused lines read true (#62, #63).

Touches: deliberation only: `ui-src/` (and its kit copy), `ui/` (rebuilt), `logic/` only as far as #33's replay call needs, `tests/`, the design/TECHNICAL lines that record these parts as missing, and `factory/tasks/`. Interfaces: creates or changes none. `wit/deliberation.wit` stays as it is (`retract` already exists), and C1 and C8 are unchanged. No other deliberation slice is in flight.
Constraints:
- Leaves out #32 (step 2: sway on any node, the exploration queue, the stop reason) and #34 (needs FUNCTIONAL rules first).
- Deputy decision: the one-click demo is in scope now. S269 scoped it to the cassette because P15 was missing. P15 is done (S278, attitudes#41), and rating and ranking run theirs from their own page the same way.
- The judge stays the C8 fake. Real Jev is only a Mac probe with the human.
- `deputy compares`: the map, the node detail and the worklist, light and dark, at 1280 and 375 px, against the agora and deliberate demos (screenshots on the PR). Mac-only: none.

## Sketched

## Done

## Deputy decisions

- D-S309b (rung 1; Deputy Rock 2026-12-03 06:38): S309 BLOCKED 5b9ad2df. Clearing a stance confirmed in Attitudes needs a C1 participant-authenticated clear, which does not exist (C1 refuses a capability acting as self). A: outcome 3 is narrowed. The page clears drafts and retracts what deliberation may act on, and a confirmed stance is cleared through a labelled link to Attitudes. This is recorded as a known limit in TECHNICAL, and #27 stays open for the rest. Clause: attitudes TECHNICAL 7 (owner calls are page-only). undo: a later slice once C1 gains the clear.
- D-S309 (Door C, by precedent of ranking D001, rung 2 concluded 2026-12-02; Deputy Rock 2026-12-03 06:25): S309 BLOCKED (8a0cb3f1) on the one-click demo. Answer A: add `api.run-demo(space)` to `wit/deliberation.wit`, through C1 `api.replay` with deliberation's own role into an empty demo space, as ranking and rating do. C1 is unchanged; first-use grants stay a known limit. undo: drop the call and go back to the attitudes-page handoff.
- D-POS 2026-12-02 (Deputy Rock, rung 1; for veto): a position is a root claim of its own question: its key includes the question, so "Yes" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5. Clauses: F-DEL-1 (a deliberation has its positions), the S269 r2 user-sim (a new Yes/No question answered from another question's map); F-MAP-1 read literally made positions shared. Undo: drop the question from the position key.

- 2026-12-02 S269 BLOCKED (C1 gaps): build the interim on C1 as on main: page stances are drafts confirmed on the attitudes page (the human's interim, rating Human answers 2026-12-01); the judge's impression in deliberation's own capability voice with the judge in provenance (one judge voice per capability, a known limit until C1 offers a checked role completion; demand routed to attitudes); open on a typed question or an approved-kind subject; claim id per F-MAP-1 with an in-crate SHA-256, NFC a known limit.

- 2026-12-02 S269 C4 (`deliberation.wit`, public, Door C): the narrow interface (A) for step 1; `govern` takes `roles`, `judges`, `muted` lists so later steps add without a version bump; inspect shows current entries only (history: attitudes#29); `impression`, `take`, `import` join in their steps.

## Human answers

## Waiting on the human

## Friction

## Suite time
