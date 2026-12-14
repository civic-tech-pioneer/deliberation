# Deliberation: functional

What the deliberation capability does, without technology. `VISION.md` says
why, `TECHNICAL.md` how. The foundation's terms
(`../attitudes/design/FUNCTIONAL.md` section 1) hold here.

## 1. Terms

| Term | Meaning |
|---|---|
| deliberation | A map of claims and edges about one question subject, in a space. |
| question subject | What is asked about: a typed question, or any subject from any capability. |
| root | A claim the deliberation answers: the question as a proposition, or one of its positions or readings. |
| reading | One interpretation of the question, stated as a claim (F-DEL-6). Not a semantics' value on a node, which TECHNICAL 5 calls a semantics reading. |
| claim | A subject: one proposition, such as "Fare revenue covers a third of costs". |
| edge | A subject: one node supports or attacks another node. |
| node | A claim or an edge. |
| raise | An author puts a node into the map. A node can have several raisers. Raising gives no stance. |
| stance | An attitude: an author's belief in a node, from 0 to 1. A person's stance is an opinion unless they mark it an assessment. |
| judge | An agent voice in the judge role: a judge profile, or an outside agent the participant let judge. Jev is the default profile. |
| impression | A judge's stance on a node before any argument, in its own agent voice. Always an assessment. |
| credence | The aggregate for a node, from stances, impressions and arguments, under a lens. |
| answer | The credence of each root. |
| value of information | How far, in expectation, resolving a node would move the answer. |
| crux | One of the three nodes with the highest value of information. |
| sway | How far a root moves between a node false and the node true, signed. |
| transcript | An ordered list of utterances (speaker label, turn, text) from a conversation. |

## 2. Requirements

### 2.1 Deliberations (serves V1, V4)

- **F-DEL-1** A participant, a calling mod or an agent opens a deliberation on a typed question or a subject, with up to five positions. Opening the same subject again in a space finds the same deliberation.
- **F-DEL-2** Without positions or readings, the question is the one root. With positions, each is a root claim belonging to that question. The same position text under another question makes a different node.
- **F-DEL-3** A deliberation has a budget: claims and rounds. A default fills it in.
- **F-DEL-4** The participant can pause, resume and stop exploration. Stop cancels queued rounds; rounds in flight finish.
- **F-DEL-5** The deliberation's creator chooses which roles and which judges run on it, and which voices are muted (attitudes `F-APP-3`).
- **F-DEL-6** A participant, a calling mod or an agent can open a deliberation with up to three readings instead of positions: each reading is one interpretation of the question. Each reading is a root claim belonging to that question, as a position is (F-DEL-2): the same reading text under another question makes a different node. A deliberation has positions or readings, not both.
- **F-DEL-7** A question round continues after the page closes and watane quits. On reopen it resumes from its last finished step, without running a finished step again, and shows whether the round finished or failed.

### 2.2 The map (serves V3)

- **F-MAP-1** An author raises a claim with its text. Two authors who raise the same text raise the same claim, except a position or a reading belongs to its question (F-DEL-2, F-DEL-6). Case, spacing and a final full stop do not count; a question mark does.
- **F-MAP-2** An author raises an edge: a polarity, a source node and a target node, which may be an edge. The same three make the same edge.
- **F-MAP-3** A node stays in the map while one raiser has not retracted it and it reaches a root through edges.
- **F-MAP-4** Nobody edits another author's node. Other words are a new claim.
- **F-MAP-5** An ordinary claim or edge may sit in several deliberations of a space; it is one subject with one set of stances. A position or a reading is scoped to its question (F-DEL-2, F-DEL-6).

### 2.3 Stances and judges (serves V6, V8)

- **F-STN-1** An author gives a stance on any node. A newer one replaces their older one; retracting removes their voice.
- **F-STN-2** Raising a node gives no stance. The participant is asked for one and may skip. Proposers only raise.
- **F-STN-3** A person's stance is an opinion; they may mark one an assessment (attitudes `F-ATT-5`).
- **F-JDG-1** Judge is a role any agent can fill: a judge profile the participant enables, or an outside agent using the interface with the participant's consent (attitudes `F-AGT-5`).
- **F-JDG-2** Each running judge gives an impression on each new node: a claim's plausibility alone with the question, an edge's strength as if its source were true. An impression is an assessment.
- **F-JDG-3** An impression is labelled with the judge and the participant, such as "judge (Jev) for Alice". "Outside my knowledge" counts as one half.
- **F-JDG-4** Jev (TypeSafe System One) is the default judge profile. Several judges may run on one deliberation, each in its own voice.
- **F-JDG-5** A judge answer is awaited once per request key. A restart retains that key, so retrying the same judgment neither polls for an answer nor spends the judge budget again.

### 2.4 Credence and the answer (serves V2, V7)

- **F-CRD-1** Every node has a credence from 0 to 1 under the reader's lens: people only, agents only, or both; opinions, assessments, or both; minus the authors and judges the reader dropped.
- **F-CRD-2** Supports raise a node from its base, attacks lower it; each argument weighs by its edge's credence times its source's.
- **F-CRD-3** A node without counted stances or impressions starts at one half.
- **F-CRD-4** Cycles are allowed. A node that did not settle is marked so.
- **F-CRD-5** A node opens to show its base, every stance and impression with its author, voice and basis, every argument with its weight, the semantics and the lens.
- **F-CRD-6** The root shows, per judge, when that judge's impression and the credence from arguments fall on opposite sides.
- **F-CRD-7** The view shows a consensus over several semantics and their spread.
- **F-CRD-8** The answer, the cruxes and every node's credence are read through deliberation's interface, under a named lens.

### 2.5 Exploration (serves V4)

- **F-EXP-1** A round asks each proposer in turn for arguments for and against one node; the second sees the first's.
- **F-EXP-2** Each argument is in canonical form: one checkable proposition, a reason not a conclusion, explicit subject and scope, no hedges, dated only when time matters, at most 25 words.
- **F-EXP-3** The sorter sorts each proposal: add, duplicate, replace, merge, refine, other side, undercut, or drop.
- **F-EXP-4** Replace and merge touch only nodes that only agents raised.
- **F-EXP-5** A link is explored like a claim: why it holds and why it fails, never whether its source is true.
- **F-EXP-6** The next round goes to the node with the highest value of information, halved for each round it already had.
- **F-EXP-7** Exploration stops when every node is below a threshold or the budget is spent, and says which.
- **F-EXP-8** A failed proposer, sorter, judge or extraction step is skipped and shown; it never stops the deliberation.
- **F-EXP-10** A failed role step distinguishes not allowed, refused, unavailable, failed and unreadable in the page's explanation. A failed judge step names its typed cause.
- **F-EXP-9** A rejected proposal is not proposed again for that node.

### 2.6 Transcripts (serves V6)

- **F-TRN-1** The participant pastes or opens a transcript and maps each speaker label to themself, to a member (Later), or to nobody.
- **F-TRN-2** The extractor finds claims, "X because Y" relations and stances, by rules and, with consent, by an agent. Bad items are rejected with their reason.
- **F-TRN-3** What a mapped speaker said becomes drafts in that speaker's name; only they confirm them.
- **F-TRN-4** What a speaker mapped to nobody said is raised in the extractor's voice, never with a stance, marked "said by Eve, turn 12".
- **F-TRN-5** Every node from a transcript shows its utterances: transcript, turn, speaker; a quote only if the participant allows it.
- **F-TRN-6** Importing the same transcript again gives the same result without asking the agent again.

### 2.7 Worklist and roles (serves V5, V6)

- **F-WLS-1** The worklist holds: cruxes without the reader's stance, unexplored nodes with high value of information, claims without stances, nodes without a running judge's impression, unconfirmed drafts.
- **F-ROL-1** Roles: proposer, sorter, judge, extractor, facilitator. Each takes only its items.
- **F-ROL-2** No role states in a person's name; it drafts, and the person confirms (attitudes `F-AGT-2`).
- **F-ROL-3** A role turn is one awaited call. A draft recovered after a quit remains pending until the person confirms it; replay alone never confirms or publishes that draft.

### 2.8 Interface (serves V9, V6)

- **F-USE-1** The interface does everything the page does (attitudes `F-APP-5`): list, open, govern, pause and stop deliberations; read the map, answer, cruxes, worklist and every attitude behind a node; raise, give stances and impressions, retract, import a transcript. The page, granted mods and agents (as a toolset, attitudes `F-AGT-5`) use the same interface.
- **F-USE-2** A caller raises claims and edges and gives stances or impressions in its own agent voice, or drafts them in the participant's name. Nothing becomes a person's stance without their confirmation.
- **F-USE-3** Every write names its caller in its provenance.
- **F-USE-4** A value from another capability enters a deliberation only as an attitude that an app states, with its source named in provenance (attitudes `F-AGG-4`).

### 2.9 Page (serves V9, V7)

The page meets attitudes' shared rules `F-APP-1` to `F-APP-5` and `F-SHW-1` to `F-SHW-8` (`../attitudes/design/FUNCTIONAL.md` 2.7). It calls only deliberation's interface.

- **F-PAG-1** The page lists the participant's deliberations per space, each with its question, its answer under the reader's lens and its state: exploring, paused, stopped or done.
- **F-PAG-2** The page opens a deliberation on a typed question, or on any subject in the space, with positions and a budget.
- **F-PAG-3** The creator sets the budget, pauses, resumes and stops exploration, and chooses roles, judges (Jev by default) and muted voices.
- **F-PAG-4** Every node opens to its stances and impressions: author, voice, basis, state, provenance and history (attitudes `F-APP-2`, F-CRD-5).
- **F-PAG-5** A person raises claims and edges, gives stances, retracts their own, confirms drafts and imports a transcript from the page.
- **F-PAG-6** The demo: a question typed by the viewer, explored live by the proposers and the default judge.
- **F-PAG-7** Reopening a question reads the round's saved progress, result, failures and pending drafts; it does not depend on the page having stayed open during exploration.
- **F-SHW-D1** The map grows live: claims as cards, pros and cons apart, edges as visible things that can themselves be attacked; a new argument arrives with a short motion where it lands.
- **F-SHW-D2** Each node shows its credence as a bar that moves as arguments arrive; the question's answer is the largest number on the page.
- **F-SHW-D3** The cruxes are marked on the map and listed beside it: "what would change the answer".
- **F-SHW-D4** Hovering a node shows its sway: how far the answer moves if it is true or false.
- **F-SHW-D5** The exploration queue is visible: what the proposers look at next and why (value of information), with expand and stop on each claim.
- **F-SHW-D6** A research view shows the semantics' spread behind the consensus.
- **F-SHW-D7** With a transcript, it sits beside the map; a claim highlights the lines it came from, and a line highlights its claims.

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

## 4. Later

Waits for shared spaces between several people in the foundation.

- **F-WLS-2** The worklist holds "ask P about C" for the people whose stance would move the answer most.
