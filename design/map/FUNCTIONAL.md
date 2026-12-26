# Deliberation map: functional specification

The map capability runs a deliberation: opening it on a question, the map of claims and edges,
stances and judges' impressions, exploration by agent roles, transcripts, the worklist, and the
interface and page through which a person, a calling mod or an agent does all of it. It reads
credence, answers and cruxes from the credence capability. Ids keep their `F-<AREA>-<n>` form; terms
both capabilities use are in [the index](../FUNCTIONAL.md).

## Terms

| Term | Meaning |
|---|---|
| reading | One interpretation of the question, stated as a claim (F-DEL-6). Not a semantics' value on a node, which credence calls a semantics reading. |
| raise | An author puts a node into the map. A node can have several raisers. Raising gives no stance. |
| transcript | An ordered list of utterances (speaker label, turn, text) from a conversation. |

## Requirements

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
  After a take-back removes other claims from the map, the page names those claims, says that the person's stances on them are kept, and offers a way to revisit each one.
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
- **F-USE-2** Deliberation's own page lets the person raise claims and edges and give stances in their own voice at once. Every other caller raises claims and edges and gives stances or impressions in its agent voice, or drafts them in the participant's name. Nothing another caller gives becomes a person's stance without their confirmation.
- **F-USE-3** Every write names its caller in its provenance.
- **F-USE-4** A value from another capability enters a deliberation only as an attitude that an app states, with its source named in provenance (attitudes `F-AGG-4`).

### 2.9 Page (serves V9, V7)

The page meets attitudes' shared rules `F-APP-1` to `F-APP-5` and `F-SHW-1` to `F-SHW-8` (`../attitudes/design/store/FUNCTIONAL.md` 2.7). It calls only deliberation's interface.

- **F-PAG-1** The page lists the participant's deliberations per space, each with its question, its answer under the reader's lens and its state: exploring, paused, stopped or done.
- **F-PAG-2** The page opens a deliberation on a typed question, or on any subject in the space, with positions and a budget.
- **F-PAG-3** The creator sets the budget, pauses, resumes and stops exploration, and chooses roles, judges (Jev by default) and muted voices.
- **F-PAG-4** Every node opens to its stances and impressions: author, voice, basis, state, provenance and history (attitudes `F-APP-2`, F-CRD-5).
- **F-PAG-5** A person raises claims and edges, gives stances and retracts them on deliberation's own page; these count at once as theirs. Drafts made by others in their name still wait for confirmation and can be confirmed or dropped in Attitudes. The person can import a transcript from the page.
- **F-PAG-6** The demo: a question typed by the viewer, explored live by the proposers and the default judge.
- **F-PAG-7** Reopening a question reads the round's saved progress, result, failures and pending drafts; it does not depend on the page having stayed open during exploration.
- **F-SHW-D1** The map grows live: claims as cards, pros and cons apart, edges as visible things that can themselves be attacked; a new argument arrives with a short motion where it lands.
- **F-SHW-D2** Each node shows its credence as a bar that moves as arguments arrive; the question's answer is the largest number on the page.
- **F-SHW-D3** The cruxes are marked on the map and listed beside it: "what would change the answer".
- **F-SHW-D4** Hovering a node shows its sway: how far the answer moves if it is true or false.
- **F-SHW-D5** The exploration queue is visible: what the proposers look at next and why (value of information), with expand and stop on each claim.
- **F-SHW-D6** A research view shows the semantics' spread behind the consensus.
- **F-SHW-D7** With a transcript, it sits beside the map; a claim highlights the lines it came from, and a line highlights its claims.


## Offer

- When the credence capability reads a question's map under a lens, map gives every node that reaches a root, its edges, and the stances and impressions that the lens counts.

## Scenarios

| Scenario | Requirements |
|---|---|
| Alice asks a question (index journeys) | F-DEL-1, F-DEL-5, F-PAG-2, F-PAG-3, F-JDG-4, F-EXP-1 |
| An attack on the link | F-MAP-2, F-STN-1 |
| A meeting | F-TRN-1, F-TRN-2, F-TRN-3, F-TRN-4 |
| Her coding agent joins | F-USE-1, F-USE-2, F-JDG-1, F-JDG-4 |

## Later

Waits for shared spaces between several people in the foundation.

- **F-WLS-2** The worklist holds "ask P about C" for the people whose stance would move the answer most.
