# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

### S300: deliberation upkeep: a refused subject kind breaks every space (#48), S296 polish

Sketched 2026-12-03 01:05 UTC by Deputy Scissors. Upkeep lane. Builder codex, reviewer claude. Exempt from the size rule (upkeep). spec-check: not rerun (fixes behaviour to FUNCTIONAL as written; no spec text changes).
Issues, guards and core first: #48 (core: a subject id whose kind attitudes refuses makes every later api.open and api.answer fail with invalid_kind, in every space), then #49 (pin the caller check), #50 (refusals without a next step), #51 (the "Enable this role" attention line), #52 (raw ids and stale errors on the page).
Outcomes (user-sim, on watane-dev serve with attitudes and the agentic-harness mock):
1. After opening a question on a subject whose kind attitudes refuses, the refusal names the problem and a next step, and later opens and answers in that space and others still work; #48's live red test passes (#48; core).
2. Every logic refusal the page or MCP can hit gives a next step (#50).
3. The attention line no longer reads as the person's own failure, and goes once the role is enabled (#51).
4. The page shows no raw ids for a person's own rows or a question's creator, an open-form error clears when the person moves on (#52), and #49's test pins the caller check.
The PR body lists `Fixes #n` per issue closed, and names any item left open.
Touches: `logic/src/open.rs` and its callers, `ui-src/`, `ui/` (rebuilt), `scripts/`, `tests/`, `factory/tasks/`. Interfaces: none created or changed (C1 declaration as attitudes takes it).
Constraints: no edits outside deliberation; the kit copy is not hand-edited (an attitudes issue if the kit needs a change). `deputy compares`: none (labels and wording only; no layout change).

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
