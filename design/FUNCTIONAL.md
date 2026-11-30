# Deliberation: functional

What the deliberation capability does, without technology. `VISION.md` says
why, `TECHNICAL.md` how. The foundation's terms
(`../attitudes/design/FUNCTIONAL.md` section 1) hold here.

## 1. Terms

| Term | Meaning |
|---|---|
| deliberation | A map of claims and edges about one question subject, in a space. |
| question subject | What is asked about: any subject, from any capability (a triage item, a typed question). |
| root | A claim the deliberation answers: the question as a proposition, or one of its positions. |
| claim | A subject: one proposition, such as "Fare revenue covers a third of costs". |
| edge | A subject: one node supports or attacks another node. |
| node | A claim or an edge. |
| raise | An author puts a node into the map. A node can have several raisers. |
| stance | An attitude: an author's belief in a node, from 0 to 1. |
| impression | Jev's stance on a node before any argument, in its own agent voice. |
| credence | The aggregate for a node, from stances and arguments, under a lens. |
| answer | The credence of each root. |
| value of information | How far, in expectation, resolving a node would move the answer. |
| crux | One of the three nodes with the highest value of information. |
| sway | How far a root moves between a node false and the node true, signed. |
| transcript | An ordered list of utterances (speaker label, turn, text) from a conversation. |

## 2. Requirements

### 2.1 Deliberations

- **F-DEL-1** A participant or a calling mod opens a deliberation on a subject, with an optional question text and up to five positions. Opening the same subject again in a space finds the same deliberation.
- **F-DEL-2** Without positions, the question text is the one root. With positions, each is a root.
- **F-DEL-3** A deliberation has a budget: claims and rounds. A default fills it in.
- **F-DEL-4** The participant can pause, resume and stop exploration. Stop cancels queued rounds; rounds in flight finish.

### 2.2 The map

- **F-MAP-1** An author raises a claim with its text. Two authors who raise the same text raise the same claim. Case, spacing and a final full stop do not count; a question mark does.
- **F-MAP-2** An author raises an edge: a polarity, a source node and a target node, which may be an edge. The same three make the same edge.
- **F-MAP-3** A node stays in the map while one raiser has not retracted it and it reaches a root through edges.
- **F-MAP-4** Nobody edits another author's node. Other words are a new claim.
- **F-MAP-5** A node may sit in several deliberations of a space; it is one subject with one set of stances.

### 2.3 Stances and the judge

- **F-STN-1** An author gives a stance on any node. A newer one replaces their older one; retracting removes their voice.
- **F-STN-2** Raising a node gives no stance. The participant is asked for one and may skip.
- **F-JDG-1** With the participant's consent, Jev gives an impression on each new node: a claim's plausibility alone with the question, an edge's strength as if its source were true.
- **F-JDG-2** An impression is labelled "judge (Jev) for Alice". "Outside my knowledge" counts as one half.

### 2.4 Credence and the answer

- **F-CRD-1** Every node has a credence from 0 to 1 under the reader's lens: people only, agents only, or both.
- **F-CRD-2** Supports raise a node from its base, attacks lower it; each argument weighs by its edge's credence times its source's.
- **F-CRD-3** A node without counted stances starts at one half.
- **F-CRD-4** Cycles are allowed. A node that did not settle is marked so.
- **F-CRD-5** A node opens to show its base, every stance with its author, every argument with its weight, the semantics and the lens.
- **F-CRD-6** The root shows when Jev's impression and the credence from arguments fall on opposite sides.
- **F-CRD-7** From step 4 the view shows a consensus over several semantics and their spread.
- **F-CRD-8** The answer is an aggregate other capabilities read as an input (F-AGG-4).

### 2.5 Exploration

- **F-EXP-1** A round asks each proposer in turn for arguments for and against one node; the second sees the first's.
- **F-EXP-2** Each argument is in canonical form: one checkable proposition, a reason not a conclusion, explicit subject and scope, no hedges, dated only when time matters, at most 25 words.
- **F-EXP-3** Triage sorts each proposal: add, duplicate, replace, merge, refine, other side, undercut, or drop.
- **F-EXP-4** Replace and merge touch only nodes that only agents raised.
- **F-EXP-5** A link is explored like a claim: why it holds and why it fails, never whether its source is true.
- **F-EXP-6** The next round goes to the node with the highest value of information, halved for each round it already had.
- **F-EXP-7** Exploration stops when every node is below a threshold or the budget is spent, and says which.
- **F-EXP-8** A failed proposer, triage or extraction step is skipped and shown; it never stops the deliberation.
- **F-EXP-9** A rejected proposal is not proposed again for that node.

### 2.6 Transcripts

- **F-TRN-1** The participant pastes or opens a transcript and maps each speaker label to themself, to a member (step 5), or to nobody.
- **F-TRN-2** The extractor finds claims, "X because Y" relations and stances, by rules and, with consent, by an agent. Bad items are rejected with their reason.
- **F-TRN-3** What a mapped speaker said becomes drafts in that speaker's name; only they confirm them.
- **F-TRN-4** What a speaker mapped to nobody said is raised in the extractor's voice, never with a stance, marked "said by Eve, turn 12".
- **F-TRN-5** Every node from a transcript shows its utterances: transcript, turn, speaker; a quote only if the participant allows it.
- **F-TRN-6** Importing the same transcript again gives the same result without asking the agent again.

### 2.7 Worklist and roles

- **F-WLS-1** The worklist holds: cruxes without the reader's stance, unexplored nodes with high value of information, claims without stances, unconfirmed drafts.
- **F-WLS-2** From step 5 it holds "ask P about C" for the people whose stance would move the answer most.
- **F-ROL-1** Roles: proposer, triage (Jev), extractor, facilitator. Each takes only its items.
- **F-ROL-2** No role states in a person's name; it drafts, and the person confirms (F-AGT-2).

### 2.8 Interface and page

- **F-USE-1** A granted mod opens a deliberation, reads its answer and cruxes under a lens, and adds claims and edges as the participant's drafts.
- **F-USE-2** The showcase page starts a deliberation on any subject or typed question, shows the map, the answer, the lens and the worklist.

### 2.9 Showcase page

It meets the shared rules F-SHW-1 to F-SHW-8 (`../attitudes/design/FUNCTIONAL.md` 2.7). F-USE-2 is this page. The demo: a question typed by the viewer, explored live by the proposers and the judge.

- **F-SHW-D1** The map grows live: claims as cards, pros and cons apart, edges as visible things that can themselves be attacked; a new argument arrives with a short motion where it lands.
- **F-SHW-D2** Each node shows its credence as a bar that moves as arguments arrive; the question's answer is the largest number on the page.
- **F-SHW-D3** The cruxes are marked on the map and listed beside it: "what would change the answer".
- **F-SHW-D4** Hovering a node shows its sway: how far the answer moves if it is true or false.
- **F-SHW-D5** The exploration queue is visible: what the proposers look at next and why (value of information), with expand and stop on each claim.
- **F-SHW-D6** A research view shows the semantics' spread behind the consensus.
- **F-SHW-D7** With a transcript, it sits beside the map; a claim highlights the lines it came from, and a line highlights its claims.

## 3. Journeys

**Triage sends three items.** Alice's triage ranks twelve items and opens a
deliberation on each of the top three: "is this the most important work
now?". Proposers and Jev run on her plan. Ten minutes later item 2 shows
0.71 under "both"; under "people only" it sits near one half, since she
has given no stance yet.

**Alice reads the cruxes.** Item 2's top crux is "The release blocks on the
migration", sway +0.4. She gives it 0.2; the answer drops to 0.48 and
triage, which reads the answer as a dimension, moves item 2 down.

**An attack on the link.** A proposer raised "Bob is away in March" as an
attack on "Bob can review the migration". Alice grants Bob is away but
raises "Carol can review it" as an attack on the edge. The edge fades, the
claim climbs back, and nobody had to deny Bob's holiday.

**A meeting.** Alice pastes the planning call. The extractor drafts her
three claims and stances in her name; she confirms two. Eve's point stays
raised by the extractor, labelled "said by Eve, turn 12", until Alice
raises it herself.
