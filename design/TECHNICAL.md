# Deliberation: technical specification

## 9. Constraints

Realises: –  facts both capabilities rely on.

The mod holds the page, the interface, the roles' jobs and private state
(queue, rounds, rejections, notes, judge cache, cassette, transcripts);
losing it costs rounds, never truth. Its aggregates link `attitudes-agg` and
form one DAG: map, credence, answer, value of information, cruxes, worklist.
They read only `deliberation.*` kinds (attitudes `F-AGG-4`). It is a watane
mod: Rust logic built to Wasm, a page, and the WIT world between them
(`AGENTS.md`). Each capability's TECHNICAL holds its own sections, numbered
once across deliberation, so `TECHNICAL 4` in a `//!` line names one section
wherever it lives. Ported rules cite `../computenet` `demo/agora`,
`demo/deliberate/SPEC.md` (EXP-, CRED-) and `demo/dialogue`.

## 10. Parts

Realises: –  the map of where each section lives.

| Capability | Sections | Code | Depends on |
|---|---|---|---|
| [map](map/TECHNICAL.md) | 1, 4, 5, 6, 7, 8 | `logic/src/` except the credence files; `ui-src/`, `wit/`, `tests/`, `scripts/` | credence |
| [credence](credence/TECHNICAL.md) | 2, 3 | `logic/src/credence.rs`, `catalog.rs`, `answer.rs`, `crux.rs` | nothing inside deliberation |

Credence is pure: it reads the map it is given and writes nothing. Map calls it; credence never calls
map. Section 4's exploration plan and worklist, and section 5's `answer`, `cruxes`, `sways` and
`research`, read credence's results.

## 11. Shared

Realises: F-USE-1, F-CRD-8

The public facade is map's interface, C4 (TECHNICAL 5): the page, calling mods and agents read
credence's results only through it. Credence offers plain functions inside the crate, over the map and
lens that map passes; nothing else crosses. The terms both use are in the index FUNCTIONAL.

## 12. Security

Realises: F-USE-2, F-USE-3, F-ROL-2

Only map writes: every write goes through C1 in a labelled voice and names its caller in provenance.
Only the authenticated `page` caller of deliberation's own page uses C1 `state-as` and `retract-as`
in the person's voice in a local space; a shared-space page stance keeps its draft path. All other callers retain agent or draft paths, and an agent's draft counts
only after the person confirms it (map, TECHNICAL 4 and 5). Not protected: C1 takes deliberation's
word that the person acted on its own page; C1 cannot independently verify that UI action.
Credence reads the map it is given and writes nothing, so a change to a semantics cannot
change what anyone stated.

## 13. Test plan

Realises: –  fixtures both capabilities use.

| Kind | Where |
|---|---|
| unit tests, per capability | `#[cfg(test)] mod tests` beside each file of `logic/src/` |
| contract tests through C4 | `tests/*.json`, run by `watane-dev test` |
| cross-mod and live C4 checks | `scripts/ac1_cross_mod_contracts.py`, `scripts/c4_contracts.py` |
| page tests | beside each component in `ui-src/` |

## Decisions

Realises: –  the rules in force with their reasons.

Each capability's TECHNICAL holds its own decisions; none spans both.

## Not designed yet

Each capability's TECHNICAL lists its own.
