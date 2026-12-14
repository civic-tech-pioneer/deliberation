# Deliberation map: vision

The map capability is the one place that runs a deliberation: it holds each question and its map of
claims and edges, takes the contributions of people and agents, explores the map with agent roles,
and offers all of it through one interface and its page.

## Why

People, calling mods and agent roles all add to a deliberation and steer it: they open questions,
raise claims and edges, give stances and impressions, run rounds and confirm drafts. One part keeps
that map and decides who may change what, so every contribution is labelled with its voice and
nothing reaches a person's name without that person.

## Role

Information holder; coordinator.

## Goals served

| Goal | How the map capability serves it |
|---|---|
| V1 Any subject can be questioned | It opens a deliberation on a typed question or any subject, and offers it through the interface. |
| V3 Attack the link | It holds edges as nodes that can be raised, stanced, attacked and supported. |
| V4 Breadth where it matters | Its proposer rounds widen the map, best first, within the budget. |
| V5 Cruxes and next steps | It keeps the worklist of what needs a person, a role or a judge next. |
| V6 Each speaks for themself | It keeps each voice labelled and holds agents' words for a person as drafts until that person confirms. |
| V8 Judges are a role | It runs the judges the creator enables, in their own voices. |
| V9 Seen working | Its page and its interface do the same things. |

## Responsibilities

- knows each deliberation: its question, roots, budget, roles, judges and state;
- knows the map: claims and edges, who raised them, and the stances and impressions on them;
- decides who may change a deliberation: its creator governs it, and a person's stance is that person's;
- does exploration: proposer rounds, sorting and judging, best first within the budget;
- does extraction from a transcript, with drafts in each mapped speaker's name;
- knows the worklist: what needs a person, a role or a judge next;
- does the interface and the page through which people, mods and agents do all of it.

## Secrets

How claims and edges are keyed and stored, how a round is recorded and resumed after a quit, and how
a role's answer is held until it is confirmed.

## Never

- **VB8** Never computes credence, the answer, value of information or cruxes: credence does.
- **VB9** Never edits another author's node: its author does, and other words are a new claim (VB2).
- **VB10** Never reads another capability's kinds or aggregates: an app above deliberation does (VB7).

## Collaborators

Relies on credence for every number it shows, on the attitude foundation for subjects, stances and
roles, on agent sessions for its roles, on a judge provider for impressions, and on the host for its
state, timers and grants. Relied on by people on its page, by calling mods and by agents.

## Success

- A person opens a question, and agent roles widen its map within the budget while the page shows
  what they look at next and why exploration stopped.
- A transcript's claims and stances appear in a speaker's name only as drafts until that speaker
  confirms them.
- A calling mod or an agent does through the interface everything the page does.
