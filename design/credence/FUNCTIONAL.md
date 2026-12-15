# Deliberation credence: functional specification

Credence computes, from the map's stances, impressions and arguments under a reader's lens, each
node's credence, the answer, the semantics catalog, value of information, cruxes and sway. It offers
them to the map capability, whose interface and page show them. Ids keep their `F-<AREA>-<n>` form;
terms are in [the index](../FUNCTIONAL.md).

## Terms

| Term | Meaning |
|---|---|
| semantics | A named, versioned rule that turns stances, impressions and arguments into credence. One is the default; the others form the semantics catalog. |
| consensus | One credence for a node over several semantics of the catalog. |
| spread | The lowest and highest credence of a node over the semantics of the catalog. |

## Requirements

### 2.4 Credence and the answer (serves V2, V7)

- **F-CRD-1** Every node has a credence from 0 to 1 under the reader's lens: people only, agents only, or both; opinions, assessments, or both; minus the authors and judges the reader dropped.
- **F-CRD-2** Supports raise a node from its base, attacks lower it; each argument weighs by its edge's credence times its source's.
- **F-CRD-3** A node without counted stances or impressions starts at one half.
- **F-CRD-4** Cycles are allowed. A node that did not settle is marked so.
- **F-CRD-5** A node opens to show its base, every stance and impression with its author, voice and basis, every argument with its weight, the semantics and the lens.
- **F-CRD-6** The root shows, per judge, when that judge's impression and the credence from arguments fall on opposite sides.
- **F-CRD-7** The view shows a consensus over several semantics and their spread.
- **F-CRD-8** The answer, the cruxes and every node's credence are read through deliberation's interface, under a named lens.


## Offer

- When the map capability asks for a map's credence under a lens, credence answers each node's credence, base, weighted arguments and whether it settled.
- When asked for the answer, it gives each root's credence under the named semantics, and whether a judge's impression and the arguments fall on opposite sides.
- When asked for value of information, cruxes or sways, it gives them for the map under the lens.

## Scenarios

| Scenario | Requirements |
|---|---|
| Alice asks a question (index journeys): the answer under "both", "people only" and "assessments" | F-CRD-1, F-CRD-3, F-CRD-8 |
| Alice reads the cruxes: the top crux, its sway, the answer moves with her stance | F-CRD-2, F-CRD-5, F-CRD-8 |
| An attack on the link: the edge fades, the claim climbs back | F-CRD-2 |
| Her coding agent joins: a second judge leans no while the arguments lean yes | F-CRD-6 |

## Later

None.
