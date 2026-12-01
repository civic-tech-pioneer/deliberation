# Deliberation: vision

Why this capability exists, what it reuses and the order of work. With
`FUNCTIONAL.md` (what) and `TECHNICAL.md` (how) it is this mod's spec chain,
in that order of truth. Status: incubating. Paths such as `spec/…` are
watane's; `../attitudes/design/…` is the foundation it stands on, whose terms
hold here.

## Why

A hard question ("should our team ship weekly?", "should our town make
buses free?") rarely gets every consideration in view, let alone the one
that would change the answer. People state what they already think; agents
can widen what is considered but must not decide it.

Deliberation is the L3 capability for that (`../attitudes/design/VISION.md`,
the layers). Authors raise claims, say that one claim supports or attacks
another, and give a stance: how much they believe it. An aggregate turns
the stances and arguments into a credence for every claim and for the
question's answer, and names the **cruxes**: the few claims that would move
the answer most. People and agents take part side by side; whose stances
count is a lens, not a mode.

The idea that makes it more than a tree of opinions, proved in
`../computenet` `demo/agora`: **an edge is a claim too.** "B attacks A" can
be attacked by someone who grants B but denies that it bears on A. An
argument weighs by its edge's credence times its source's credence, so an
attacked link fades.

Deliberation is a capability first. Its interface is its product: open a
deliberation on a typed question or on any subject, raise claims and edges,
give stances and impressions, read the answer and the cruxes, steer the
exploration. A page, another mod and an agent all use that one interface.
Its own page lists the participant's deliberations and opens each to the
live map and to every stance behind every number, to govern it, take part
in it, and demo it. Deliberation reads no other capability; an app that
combines it with rating or ranking lives above it (foundation L4).

## Goals

- **D1 Any subject can be questioned.** A deliberation is about a typed
  question or a subject from any capability (foundation A2). Its answer
  and cruxes are read through deliberation's interface.
- **D2 Credence, not votes.** Credence follows from stances and arguments by
  a named, versioned semantics. It binds nobody.
- **D3 Attack the link.** Edges are subjects like claims: raised, stanced,
  attacked and supported.
- **D4 Breadth where it matters.** Agent proposers widen the map; exploration
  goes best first by value of information, within a budget.
- **D5 Cruxes and next steps.** The worklist names cruxes, unexplored claims
  worth exploring, claims nobody took a stance on, drafts to confirm, and
  which person's stance would move the answer most.
- **D6 Each speaks for themself.** Agents raise, give input and judge in
  their own labelled voices. Nothing becomes a person's stance or claim
  without that person's confirmation (F-AGT-2), also when it was extracted
  from their words.
- **D7 Honest numbers.** A credence shows its base, arguments, semantics,
  lens and whether a cycle settled.
- **D8 Judges are a role.** Any agent can judge: a judge profile the
  participant enables, or an outside agent through the interface. A
  judge's impressions are assessments; a person's stances are opinions.
  The lens chooses which count.
- **D9 Seen working.** Everything the page does, the interface does too,
  and each step ships its page, so every step is seen working.

## Judges

A judge gives an impression on each node: how plausible a claim is alone
with the question, how strong an edge is if its source were true. The
default judge profile is Jev (TypeSafe System One). It runs as an agent
voice with the participant's consent, labelled "judge (Jev) for Alice".
Several judges may run on one deliberation, each in its own voice; a
reader's lens chooses whose impressions count.

## Sources

The rules ported here come from ComputeNet's demos in `../computenet`:

| Source | Rules |
|---|---|
| `demo/agora` | claim id by hash of canonical text, edges as claims, per-mille stances, DF-QuAD default, the semantics catalog, consensus and spread |
| `demo/deliberate` | canonical form, proposer rounds, sorting outcomes, first impressions, value of information, cruxes, sway, framing, budget |
| `demo/dialogue` | transcripts, extraction (rules and agent, recorded), provenance to utterances; here the extractor role and a transcript source |

## Order of work

Deliberation is foundation stage 4. Within it, each step is a vertical
slice: interface, aggregates and page together. Each step leaves something
usable and is the base of the next.

1. **One person, one question.** Open on a typed question or a subject;
   claims, edges, stances, a judge's impressions (Jev by default), one
   proposer, DF-QuAD, the lenses, the answer through the interface. The
   page lists deliberations, shows the map, the answer and the lens, and
   opens each node to its stances and impressions.
2. **Value of information.** Best-first exploration, budget and stop rule,
   cruxes, sway, links explored as claims, the worklist. Both proposer
   backends. The page shows cruxes, sway and the exploration queue.
3. **Transcripts.** The extractor role on a pasted transcript, drafts to the
   participant, provenance to utterances. The page puts the transcript
   beside the map.
4. **Framing and semantics.** Readings and positions as roots; the catalog,
   consensus and spread. The page gains the research view.
5. **Several people** (foundation stage 5). Shared spaces, drafts addressed
   to other speakers, the facilitator's "ask P about C", several explorers.
6. **The incremental engine** (foundation stage 6), for value-of-information
   replays on large maps.

## Non-goals

- No verdict that binds anyone; no reputation score for authors.
- No editing another author's claim. Other words are a new claim.
- No tools for proposers: they argue from what they know, as in ComputeNet.
- No recording or speech to text. Transcripts come from elsewhere.
- No minutes or summaries. The output is a map.
- No moderation for everyone: a reader's lens drops authors for themself.
- No reading another capability's kinds or aggregates. Combining them is an
  app's work.
