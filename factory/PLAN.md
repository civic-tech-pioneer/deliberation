# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

### S277: deliberation upkeep after S269; positions belong to their question
Sketched 2026-12-02 06:12 UTC by Deputy Rock. Upkeep lane (exempt from the size rule). Builder codex (rule 3: S275 codex, S276 claude), reviewer claude. spec-check: the first task changes FUNCTIONAL (D-POS below) with the spec-change skill.
Issues, core first: #9 (positions shared across questions: D-POS), #5 (no gate runs the live C4 contracts; copy checks never run in CI), #10 (one node's judge success clears another node's capped cause); then polish #6, #7, #8, #11, #12, #13 where cheap.
Outcomes: each issue's own check; for #9 on the real programs: two questions in one space, each with Yes/No, show two separate maps and two answers; a claim raised under both still is one node (F-MAP-5 holds for claims). The PR body lists `Fixes #<n>` per issue fixed.
Constraints: no change to C4 records or signatures (`deliberation.wit` as S269 merged it); a position's key changes (positions only), which needs no migration (no space holds real data yet; say so in TECHNICAL).
Touches: deliberation `logic/`, `ui-src/`, `check.sh`, `.github/workflows/` for #5, `design/`. No other deliberation slice is in flight.

## Done

## Deputy decisions

- D-POS 2026-12-02 (Deputy Rock, rung 1; for veto): a position is a root claim of its own question: its key includes the question, so "Yes" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5. Clauses: F-DEL-1 (a deliberation has its positions), the S269 r2 user-sim (a new Yes/No question answered from another question's map); F-MAP-1 read literally made positions shared. Undo: drop the question from the position key.

- 2026-12-02 S269 BLOCKED (C1 gaps): build the interim on C1 as on main: page stances are drafts confirmed on the attitudes page (the human's interim, rating Human answers 2026-12-01); the judge's impression in deliberation's own capability voice with the judge in provenance (one judge voice per capability, a known limit until C1 offers a checked role completion; demand routed to attitudes); open on a typed question or an approved-kind subject; claim id per F-MAP-1 with an in-crate SHA-256, NFC a known limit.

- 2026-12-02 S269 C4 (`deliberation.wit`, public, Door C): the narrow interface (A) for step 1; `govern` takes `roles`, `judges`, `muted` lists so later steps add without a version bump; inspect shows current entries only (history: attitudes#29); `impression`, `take`, `import` join in their steps.

## Human answers

## Waiting on the human

## Friction

## Suite time
