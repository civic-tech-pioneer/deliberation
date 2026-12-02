# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

### S288: upkeep: the S286 polish (#35 to #39) and #19: in flight (cloud, builder Codex)

Upkeep, polish; one PR, `Fixes #n` per issue in its body. Exempt from the size rule (upkeep).
- #35 demo refusals keep their own wording (the "Approve Deliberation for the demo space..." line, the "The demo could not start:" prefix).
- #36 a Govern budget outside u32 shows "Choose a valid claim and round budget.", never the raw host error; the question keeps no silent default.
- #37 each known refusal code tells the person what to do; `role_disabled` gets its own advice; the judge author and Inspect provenance read as names, not ids (or the PR says which are kept, and why).
- #38 `scripts/c4_contracts.py`: no bare StopIteration; ids matched exactly.
- #39 positions split on newlines only, as the label says.
- #19 AGENTS.md says `./check.sh` needs the sibling checkouts (accepted risk R1.3); its comments match the script.

Outcomes a user-sim checks on the built page: each refusal above, typed in, shows the sentence the issue asks for; "No, keep it closed" stays one position.
Touches: `ui-src/`, `scripts/c4_contracts.py`, `AGENTS.md`, `check.sh`. No interface change (`deliberation.wit` untouched). spec-check: none, no spec document changes.

## Sketched

## Done

## Deputy decisions

- D-POS 2026-12-02 (Deputy Rock, rung 1; for veto): a position is a root claim of its own question: its key includes the question, so "Yes" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5. Clauses: F-DEL-1 (a deliberation has its positions), the S269 r2 user-sim (a new Yes/No question answered from another question's map); F-MAP-1 read literally made positions shared. Undo: drop the question from the position key.

- 2026-12-02 S269 BLOCKED (C1 gaps): build the interim on C1 as on main: page stances are drafts confirmed on the attitudes page (the human's interim, rating Human answers 2026-12-01); the judge's impression in deliberation's own capability voice with the judge in provenance (one judge voice per capability, a known limit until C1 offers a checked role completion; demand routed to attitudes); open on a typed question or an approved-kind subject; claim id per F-MAP-1 with an in-crate SHA-256, NFC a known limit.

- 2026-12-02 S269 C4 (`deliberation.wit`, public, Door C): the narrow interface (A) for step 1; `govern` takes `roles`, `judges`, `muted` lists so later steps add without a version bump; inspect shows current entries only (history: attitudes#29); `impression`, `take`, `import` join in their steps.

## Human answers

## Waiting on the human

## Friction

## Suite time
