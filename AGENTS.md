# deliberation: where things are, for agents

A capability: argument maps on any subject, explored by people and agent roles; credence, value of information and cruxes. A backend other mods call, plus a showcase page.

Part of the collective-capabilities stack in the watane-mods collection:
`attitudes` (L1, L2), `rating`, `ranking`, `deliberation` (L3), `triage`,
`slots`, `match` (L4). Siblings are checked out beside this repository
(`../<name>`); the order of work for all of them is
`../attitudes/design/VISION.md`.

## Find the right document

| You need | Read |
|---|---|
| Why, what comes first, non-goals | `design/VISION.md` |
| What it does, journeys | `design/FUNCTIONAL.md` |
| How: kinds, aggregates, interface, open questions | `design/TECHNICAL.md` |
| The foundation's terms and contract | `../attitudes/design/` |
| What the pages look like | the canvas [Collective capabilities: showcase pages](https://claude.ai/artifact/C4BjPjTToba2GCiY6XLvBm) |
| What is built, what is next | `factory/PLAN.md`; one task's brief: `factory/tasks/<id>.md` |
| How the build process works | `.claude/factory/README.md` |
| watane's own rules | `spec/` in the watane checkout (`../../watane`) |

## How to treat them

- **The chain decides.** `design/VISION.md`, then `design/FUNCTIONAL.md`,
  then `design/TECHNICAL.md`, then code. When two disagree, fix the lower one
  at once, and each file that cites it. A sibling's chain wins over this one
  where it owns the fact (`attitudes` owns the terms and the aggregate
  contract).
- **Open questions** are the `Q<n>` items in `design/TECHNICAL.md`. Those
  that go against a vision or weaken a security check are the human's; a
  slice that depends on one waits for the answer.
- **Contracts:** the three `design/` files and this one. There are no records yet.
