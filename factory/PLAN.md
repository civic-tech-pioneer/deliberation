# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

### S303: deliberation upkeep, a proposer that was off starts when its role is enabled (S300 follow-ups)

Sketched 2026-12-03 02:46 UTC by Deputy Rock. Upkeep lane, exempt from the size rule. Builder codex (rule 3: S301 codex, S302 claude), reviewer claude. spec-check: not rerun (S300 just read these documents; this slice lifts Known limit S300, adds no rule).
Issues, core first: #55 (core: a proposer step skipped as role_disabled never runs after the role is enabled later), #56 (core: a draft confirmed in Attitudes stays marked agent-assisted, attitudes F-AGT-2), #57 (core: the proposer-off line's words match what happens), #58 (polish: use the kit's AttitudeTable, no copy), #59 (polish: stale open errors, 256-char pin, one judge label, session_refused wording).
Outcomes (user-sim, on the real programs with attitudes, the agent mock and the judge fake):
1. A person opens a question with the proposer role off, enables `proposer-claim` and `proposer-edge` minutes later, and exploration runs on that question; the skip line goes (#55; the review's live test `regress_S300_late_enabled_proposer_runs` passes). Known limit S300 is removed from design/TECHNICAL.md, or narrowed to what still holds.
2. While the proposer is off, the page says so in words about the proposer's state that are true of what happens next (#57).
3. A draft an agent made and the person confirmed in Attitudes shows the agent-assisted mark on the map (#56); the Inspect table is the kit's own (#58).
4. #59's four items are fixed or closed with why. The PR body lists `Fixes #n` per issue closed.
Touches: `logic/` (runner and its retry), `ui-src/`, `ui/` (rebuilt), `tests/`, `design/TECHNICAL.md`, `factory/tasks/`. Interfaces: none created or changed; consumes C1 and C5 as on their main. If #55 needs an interface change (a C1 event for role enabling, say), stop and ask the deputy (BLOCKED) instead of making it.
Constraints: no edits outside deliberation. F-EXP-8 holds: a failed proposer step is skipped and shown.

## Done

## Deputy decisions

- D-POS 2026-12-02 (Deputy Rock, rung 1; for veto): a position is a root claim of its own question: its key includes the question, so "Yes" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5. Clauses: F-DEL-1 (a deliberation has its positions), the S269 r2 user-sim (a new Yes/No question answered from another question's map); F-MAP-1 read literally made positions shared. Undo: drop the question from the position key.

- 2026-12-02 S269 BLOCKED (C1 gaps): build the interim on C1 as on main: page stances are drafts confirmed on the attitudes page (the human's interim, rating Human answers 2026-12-01); the judge's impression in deliberation's own capability voice with the judge in provenance (one judge voice per capability, a known limit until C1 offers a checked role completion; demand routed to attitudes); open on a typed question or an approved-kind subject; claim id per F-MAP-1 with an in-crate SHA-256, NFC a known limit.

- 2026-12-02 S269 C4 (`deliberation.wit`, public, Door C): the narrow interface (A) for step 1; `govern` takes `roles`, `judges`, `muted` lists so later steps add without a version bump; inspect shows current entries only (history: attitudes#29); `impression`, `take`, `import` join in their steps.

## Human answers

## Waiting on the human

## Friction

## Suite time
