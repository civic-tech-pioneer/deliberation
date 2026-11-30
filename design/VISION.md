# Deliberation: vision

Why this capability exists, what it reuses and the order of work. With
`FUNCTIONAL.md` (what) and `TECHNICAL.md` (how) it is this mod's spec chain,
in that order of truth. Status: incubating. Paths such as `spec/…` are
watane's; `../attitudes/design/…` is the foundation it stands on, whose terms
hold here. It replaces the drafts `agora`, `deliberate` and `dialogue`,
written on the older `circle` foundation.

## Why

A hard question ("is this the most important work?", "should our town make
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

Deliberation is not an app. It is a backend other mods call through a
watane interface (open a deliberation on a subject, read its answer and
cruxes, add claims), plus one showcase page to start and read deliberations.
Triage is its first caller: it sends its top three items in.

## Goals

- **D1 Any subject can be questioned.** A deliberation is about a subject,
  from any capability (foundation A2). Its answer's credence goes back out as an
  aggregate other capabilities read (F-AGG-4).
- **D2 Credence, not votes.** Credence follows from stances and arguments by
  a named, versioned semantics. It binds nobody.
- **D3 Attack the link.** Edges are subjects like claims: raised, stanced,
  attacked and supported.
- **D4 Breadth where it matters.** Agent proposers widen the map; exploration
  goes best first by value of information, within a budget.
- **D5 Cruxes and next steps.** The worklist names cruxes, unexplored claims
  worth exploring, claims nobody took a stance on, drafts to confirm, and
  which person's stance would move the answer most.
- **D6 Each speaks for themself.** Agents raise and judge in their own
  labelled voices. Nothing becomes a person's stance or claim without that
  person's confirmation (F-AGT-2), also when it was extracted from their words.
- **D7 Honest numbers.** A credence shows its base, arguments, semantics,
  lens and whether a cycle settled.

## What it keeps from the drafts

| From | Kept |
|---|---|
| `agora` | claim id by hash of canonical text, edges as claims, per-mille stances, DF-QuAD default, the semantics catalog, consensus and spread |
| `deliberate` | canonical form, proposer rounds, triage outcomes, Jev's first impressions, value of information, cruxes, sway, framing, budget |
| `dialogue` | transcripts, extraction (rules and agent, recorded), provenance to utterances; now the extractor role plus a transcript source, not a mod |

"With and without the judge" becomes the foundation's lens: people only,
agents only, both. The judge is Jev (TypeSafe System One), decided by the
human; it runs as an agent voice with the participant's consent.

## Order of work

Deliberation is foundation stage 4. Within it, each step leaves something
usable and is the base of the next.

1. **One person, one question.** Open on a subject (a triage item or a typed
   question), claims, edges, stances, Jev's impressions, one proposer,
   DF-QuAD, the three lenses, the answer exposed. Triage's top three go in.
2. **Value of information.** Best-first exploration, budget and stop rule,
   cruxes, sway, links explored as claims, the worklist. Both proposer
   backends.
3. **Transcripts.** The extractor role on a pasted transcript, drafts to the
   participant, provenance to utterances.
4. **Framing and semantics.** Readings and positions as roots; the catalog,
   consensus and spread.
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
