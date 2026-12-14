# Deliberation: technical specification

How deliberation is built where its capabilities meet. Each capability's TECHNICAL holds its own
sections, numbered once across deliberation, so `TECHNICAL 4` in a `//!` line names one section
wherever it lives. Ported rules cite `../computenet` `demo/agora`, `demo/deliberate/SPEC.md` (EXP-,
CRED-) and `demo/dialogue`.

## 9. Constraints

Realises: –  facts both capabilities rely on.

The mod holds the page, the interface, the roles' jobs and private state
(queue, rounds, rejections, notes, judge cache, cassette, transcripts);
losing it costs rounds, never truth. Its aggregates link `attitudes-agg` and
form one DAG: map, credence, answer, value of information, cruxes, worklist.
They read only `deliberation.*` kinds (attitudes `F-AGG-4`). It is a watane
mod: Rust logic built to Wasm, a page, and the WIT world between them
(`AGENTS.md`).

## 10. Capabilities

Realises: –  the map of where each section lives.

| Capability | Sections | Code | Depends on |
|---|---|---|---|
| [map](map/TECHNICAL.md) | 1, 4, 5, 6, 7, 8 | `logic/src/` except the credence files; `ui-src/`, `wit/`, `tests/`, `scripts/` | credence |
| [credence](credence/TECHNICAL.md) | 2, 3 | `logic/src/credence.rs`, `catalog.rs`, `answer.rs`, `crux.rs` | nothing inside deliberation |

Credence is pure: it reads the map it is given and writes nothing. Map calls it; credence never calls
map. Section 4's exploration plan and worklist, and section 5's `answer`, `cruxes`, `sways` and
`research`, read credence's results.

## Decisions

Realises: –  the rules in force with their reasons.

Each capability's TECHNICAL holds its own decisions; none spans both.

## Not designed yet

Each capability's TECHNICAL lists its own.
