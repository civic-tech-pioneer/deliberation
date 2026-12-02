# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight


## Sketched

### S296: upkeep: the S288 page polish (deliberation#43, #44, #45) (builder Codex)
Upkeep, builder Codex (cloud), reviewer Claude. Outcomes are each issue's check:
- #45 (polish): in Inspect, a background task's entry names deliberation as a capability, never as a Person, and its Author is readable, not the raw `local/deliberation`; the govern header reads "1 round" for one round.
- #43 (polish): the map's provenance labels (recorded demo, Jev judge) match only at the start of the provenance, so text inside an escaped `role-result:` value never changes a label.
- #44 (polish): the readable-error tests keep the older `value out of range for u32` host form beside the new one, and every known refusal (`not_creator`, `question_archived`, `invalid_kind` included) gives a next step.
Touches: `ui-src/src/` (Inspect, Map.tsx, readableError and their tests), the built `ui/`. No interface changes.
`deputy compares`: the Inspect and govern header wording against FUNCTIONAL; no new design.
Constraints: the PR lists `Fixes #43`, `Fixes #44`, `Fixes #45`.

## Done

## Deputy decisions

- D-POS 2026-12-02 (Deputy Rock, rung 1; for veto): a position is a root claim of its own question: its key includes the question, so "Yes" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5. Clauses: F-DEL-1 (a deliberation has its positions), the S269 r2 user-sim (a new Yes/No question answered from another question's map); F-MAP-1 read literally made positions shared. Undo: drop the question from the position key.

- 2026-12-02 S269 BLOCKED (C1 gaps): build the interim on C1 as on main: page stances are drafts confirmed on the attitudes page (the human's interim, rating Human answers 2026-12-01); the judge's impression in deliberation's own capability voice with the judge in provenance (one judge voice per capability, a known limit until C1 offers a checked role completion; demand routed to attitudes); open on a typed question or an approved-kind subject; claim id per F-MAP-1 with an in-crate SHA-256, NFC a known limit.

- 2026-12-02 S269 C4 (`deliberation.wit`, public, Door C): the narrow interface (A) for step 1; `govern` takes `roles`, `judges`, `muted` lists so later steps add without a version bump; inspect shows current entries only (history: attitudes#29); `impression`, `take`, `import` join in their steps.

## Human answers

## Waiting on the human

## Friction

## Suite time
