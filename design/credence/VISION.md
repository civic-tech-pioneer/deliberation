# Deliberation credence: vision

The credence capability is the one place that turns a map's stances, impressions and arguments into
numbers: each node's credence, the answer, value of information, cruxes and sway.

## Why

Every number deliberation shows comes from one set of rules, applied the same way on every home, so
that a number can be explained and trusted. Keeping those rules apart from the map lets a semantics
change, or a new one arrive, without touching how the map is held.

## Role

Service provider.

## Goals served

| Goal | How the credence capability serves it |
|---|---|
| V2 Credence, not votes | It computes credence from stances and arguments by a named, versioned semantics. |
| V3 Attack the link | An argument weighs by its edge's credence times its source's, so an attacked link fades. |
| V5 Cruxes and next steps | It ranks the nodes by value of information and names the cruxes. |
| V7 Honest numbers | Each credence comes with its base, arguments, semantics, lens and whether it settled. |

## Responsibilities

- does each node's credence under a reader's lens;
- does the answer: each root's credence, and where a judge and the arguments disagree;
- knows the semantics it offers and which one is the default;
- does value of information, cruxes and sway.

## Secrets

The formulas of each semantics, how cycles are solved, and the numbers that tune them.

## Never

- **VB11** Never writes to the map or stores a stance: map does.
- **VB12** Never chooses whose stances count: the reader does, through the lens map passes.

## Collaborators

Relied on by map, for its interface, its exploration and its worklist. Relies on nothing else inside
deliberation.

## Success

- The same map under the same lens gives the same numbers on every home.
- Every number opens to its base, its arguments, its semantics and its lens.
