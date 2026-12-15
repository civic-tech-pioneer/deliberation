# Deliberation: functional specification

What deliberation does as a whole, without technology. `VISION.md` says why. Deliberation is split
into two capabilities, each with its own FUNCTIONAL and TECHNICAL in its folder; this index holds the
map, the terms both use, and the journeys. Requirement ids keep their `F-<AREA>-<n>` form in every
capability. The foundation's terms (the Terms of `../attitudes/design/FUNCTIONAL.md`) hold here, and its
requirements are cited as attitudes `F-AGT-2`.

## Capabilities

| Capability | Responsibility | Offers to the others | Code | Sections |
|---|---|---|---|---|
| [map](map/FUNCTIONAL.md) | runs a deliberation: its questions and roots, the map of claims and edges, stances and judges, exploration by roles, transcripts, the worklist, and the interface and page that offer it all | the map under a lens (nodes, edges, stances and impressions) for credence to read | `logic/src/` except the credence files; `ui-src/`, `wit/`, `tests/`, `scripts/` | 1, 4, 5, 6, 7, 8 |
| [credence](credence/FUNCTIONAL.md) | computes, under a lens, each node's credence, the answer, the semantics catalog, value of information, cruxes and sway | credence, answer, catalog layers, value of information, cruxes and sways of a map, read by map's interface, exploration and worklist | `logic/src/credence.rs`, `catalog.rs`, `answer.rs`, `crux.rs` (to move to `logic/src/credence/`) | 2, 3 |

## 1. Terms

| Term | Meaning |
|---|---|
| deliberation | A map of claims and edges about one question subject, in a space. |
| question subject | What is asked about: a typed question, or any subject from any capability. |
| root | A claim the deliberation answers: the question as a proposition, or one of its positions or readings. |
| claim | A subject: one proposition, such as "Fare revenue covers a third of costs". |
| edge | A subject: one node supports or attacks another node. |
| node | A claim or an edge. |
| stance | An attitude: an author's belief in a node, from 0 to 1. A person's stance is an opinion unless they mark it an assessment. |
| judge | An agent voice in the judge role: a judge profile, or an outside agent the participant let judge. Jev is the default profile. |
| impression | A judge's stance on a node before any argument, in its own agent voice. Always an assessment. |
| credence | The aggregate for a node, from stances, impressions and arguments, under a lens. |
| answer | The credence of each root. |
| value of information | How far, in expectation, resolving a node would move the answer. |
| crux | One of the three nodes with the highest value of information. |
| sway | How far a root moves between a node false and the node true, signed. |

## 2. Requirements

None span the two capabilities: each requirement sits in the capability that owns its object.

## 3. Journeys

**Alice asks a question.** Alice opens the deliberation page and types
"Should our team ship weekly?". She enables two proposers and the default
judge. Ten minutes later the answer shows 0.71 under "both"; under "people
only" it sits at one half, since she has given no stance yet. Under
"assessments" it shows what Jev's impressions and the arguments give.

**Alice reads the cruxes.** The top crux is "Our test suite runs in under
an hour", sway +0.4. She knows it takes three, and gives it 0.2. The
answer drops to 0.48, and the page shows the bar move and why.

**An attack on the link.** A proposer raised "Bob is away in March" as an
attack on "Bob can review every release". Alice grants Bob is away but
raises "Carol can review in his place" as an attack on the edge. The edge
fades, the claim climbs back, and nobody had to deny Bob's holiday.

**A meeting.** Alice pastes the team's planning call. The extractor drafts
her three claims and stances in her name; she confirms two. Eve's point
stays raised by the extractor, labelled "said by Eve, turn 12", until
Alice raises it herself.

**Her coding agent joins.** Alice lets her coding agent use deliberation's
toolset. It raises "Weekly releases double our CI cost" in its own voice
and drafts a stance of 0.3 in her name. The draft waits in her worklist;
the claim is on the map at once, in the agent's voice. She also lets a second
judge run; the root now shows that this judge leans no while the
arguments lean yes.

## Scenarios

The journeys above cross both capabilities.

| Scenario | Requirements |
|---|---|
| Alice asks a question | F-DEL-1, F-DEL-5, F-JDG-4, F-EXP-1, F-CRD-1, F-CRD-3, F-CRD-8 |
| Alice reads the cruxes | F-STN-1, F-CRD-2, F-CRD-5, F-CRD-8, F-PAG-4 |
| An attack on the link | F-MAP-2, F-STN-1, F-CRD-2 |
| Her coding agent joins | F-USE-1, F-USE-2, F-JDG-1, F-JDG-4, F-CRD-6 |

## 4. Later

None at this level; each capability lists its own.
