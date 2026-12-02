# Plan

Kept by the deputy (`/deputy`). The factory's process: `.claude/factory/README.md`.

## In flight

## Sketched

### S286: deliberation upkeep after S269 and S277 (polish #6-#8, #16-#22)

Sketched 2026-12-02 12:35 UTC by Deputy Rock. Upkeep lane. Builder codex, reviewer claude. Exempt from the size rule (upkeep). spec-check: not rerun (docs-only records into design/TECHNICAL.md and AGENTS.md).
Issues: #22 (record accepted R1.1, R1.2 in TECHNICAL), #21 (c4_contracts.py gaps; position_claim duplicates claim), #20 (claim-id(text) can no longer give a position id), #19 (AGENTS.md/check.sh fast loop needs sibling checkouts; stale comments; as far as it goes without the factory change watane-mods#22), #18 (map tests: edge wording assertion that always passes; readableError untested), #17 (pin the #10 fix directly), #16 ("What needs attention" shows raw node ids), #8 (page texts: Rust debug JudgeError, bare not_granted, edges as support/at), #7 (provenance: timer-tick raises record caller:host; role-result value), #6 (demo tests assert one error only; proposer::recorded).
Outcomes (user-sim, on the real programs with attitudes, system-one and agentic-harness mock from main):
1. The deliberation page never shows a raw node id, a Rust debug error or a bare code: each refusal and issue reads as a sentence (#16, #8).
2. Each other issue is checked by a test that fails without its fix, or by the doc it records; the PR body lists `Fixes #n` per issue closed and says what of #19 waits on watane-mods#22.
Touches: `logic/`, `ui-src/`, `ui/` (rebuilt), `tests/`, `design/`, `AGENTS.md`, `check.sh`. Interfaces: none created or changed.
Constraints: no edits outside deliberation.

## Done

## Deputy decisions

- D-POS 2026-12-02 (Deputy Rock, rung 1; for veto): a position is a root claim of its own question: its key includes the question, so "Yes" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5. Clauses: F-DEL-1 (a deliberation has its positions), the S269 r2 user-sim (a new Yes/No question answered from another question's map); F-MAP-1 read literally made positions shared. Undo: drop the question from the position key.

- 2026-12-02 S269 BLOCKED (C1 gaps): build the interim on C1 as on main: page stances are drafts confirmed on the attitudes page (the human's interim, rating Human answers 2026-12-01); the judge's impression in deliberation's own capability voice with the judge in provenance (one judge voice per capability, a known limit until C1 offers a checked role completion; demand routed to attitudes); open on a typed question or an approved-kind subject; claim id per F-MAP-1 with an in-crate SHA-256, NFC a known limit.

- 2026-12-02 S269 C4 (`deliberation.wit`, public, Door C): the narrow interface (A) for step 1; `govern` takes `roles`, `judges`, `muted` lists so later steps add without a version bump; inspect shows current entries only (history: attitudes#29); `impression`, `take`, `import` join in their steps.

## Human answers

## Waiting on the human

## Friction

## Suite time
