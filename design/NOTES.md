# Deliberation: notes

A record, not a contract: where the history that used to sit in `TECHNICAL.md` went, and which slice
or ruling each rule came from. Read it to learn why; the rule in force is in the contract.

## Known limits and accepted risks, by their old ids

The contract states each limit as a rule of today, without its slice id. Tests and issues that cite an
old id find the rule here.

| Old id | Where the rule is now |
|---|---|
| S269.1 (no Unicode NFC) | TECHNICAL 1, canonical text |
| S269.2 (one judge voice per capability) | TECHNICAL 1, voices |
| S269.3 (external subjects need a C1 read grant) | TECHNICAL 5 |
| S269.4 (page stance drafted on attitudes' page) | TECHNICAL 5 |
| S269.5 (outside callers share the capability voice) | TECHNICAL 1, voices |
| S269.6 (setup in private state) | TECHNICAL 1 |
| S269.7 (proposer prompt lacks the path to the root) | TECHNICAL 4, proposer |
| S269.8 (identity pinned to `local/deliberation`) | TECHNICAL 5 |
| S269.9 (declared reads before C1 verifies) | TECHNICAL 5 |
| S277.13 (capped judge node not re-asked) | TECHNICAL 5 |
| S300 MCP (bare refusal codes) | TECHNICAL 5 |
| S303 R1.1 (rows capped by `role_disabled` stay capped) | TECHNICAL Decisions |
| S303 R1.2 (`agent-assisted:` on every confirmed draft) | TECHNICAL 6, live |
| S303 R1.3 (role off: one C1 call a minute) | TECHNICAL 5 |
| S303 R1.4 (agent voice on a person's row) | TECHNICAL 6, live |
| S303 R2.1 (skipped turn not asked again) | TECHNICAL 4, rounds |
| S309.1 (first-use grants and roles) | TECHNICAL 5, demo |
| S309.2 (no clear of a confirmed `self` stance) | TECHNICAL 5 |
| S336.1 (sorter on its own profile; saturation and re-ask not built) | TECHNICAL 4, sorter; Not designed yet |
| S336.2 (out-of-order proposals response) | TECHNICAL Decisions |
| S343 AR1.1 (page raise replaces the extractor's) | TECHNICAL Decisions |
| S343 AR1.2 (one transcripts blob) | TECHNICAL 5, transcripts |
| S463.1 (resume while a run ends) | TECHNICAL 4, async round |
| A1.1 (subject ID disclosure) | TECHNICAL 6, map |
| S316 AR1.1 (role pickup up to 40 s) | TECHNICAL 8, Known limits |
| S527 AR1.1 (confirmation subject allocated before its mapping) | TECHNICAL Decisions |
| AR2.1 (S365 r2, transcript box at 1280 px) | TECHNICAL Decisions |
| AR3.1 (`not_creator` on a preview retry) | TECHNICAL Decisions |
| AR4.1 (page raise in the capability voice) | TECHNICAL Decisions |
| AR-S392.1 (role-refused preview) | TECHNICAL Decisions |
| R1.1 (contract script writes the attitudes config) | TECHNICAL Decisions |
| R1.2 (old `judge not available: X` issues) | TECHNICAL Decisions |
| R2.2 (open without governance) | TECHNICAL 5 |
| R2.5 (extra re-reads on timer ticks) | TECHNICAL 6, live |
| R2.6 (early retries) | TECHNICAL 5 |

## Where interface calls came from

- S269: the first C4 signatures (TECHNICAL 5, first block). `take`, framing and catalog calls were left out of it.
- S331: `sways`, `exploration`, `steer`, the exploration plan, the worklist beside the map, "what moved".
- S336: `proposals`, rounds with two proposers and a sorter, the replace and merge guard.
- S343: `import-transcript`, `transcripts`, `transcript-nodes`, `utterances`, `stance-target`.
- S352: `research` and the semantics catalog (ruling by Deputy Rock, 2026-12-04: `wlo`, `jnb`, `woe`, `glo` from ComputeNet's `layers.py`; `euler`, `qe`, `mlp` later, issue 112).
- S360: `impression` for outside judges, and the ruling that every write uses the capability voice.
- D-S309 (Deputy, 2026-12-03): `run-demo` replays the shipped demo through C1 `api.replay`; it replaced the owner-page cassette handoff (S269) as the offline preview. S386 (Deputy Rock, 2026-12-05): F-PAG-6 is the typed live demo; the recorded run is the offline preview.
- S414: `open-readings` (F-DEL-6), added beside `open` without changing it.
- S463: the async round on `watane-durable` (initiative async-first, part M4); C5 and C8 awaited, never polled; `round-progress` and `confirm-round-draft`. It replaced durable C7 timers that polled proposer and judge jobs, and C1's `run-role` and `complete-role`, which C1 0.2.0 dropped. C1 0.2.0 shipped in attitudes S493.
- The page's draft stance confirmed in Attitudes is the interim the human approved for rating S248 and ranking S249.
- A raw host conflict never reaches a caller: the rule attitudes#148 settled for C1.

## Order of work, as the vision held it

Steps 1 to 4 are built: one person, one question (S269); value of information (S331, S336); transcripts
(S343); framing and semantics (S352, S414). Steps 5 (several people, foundation stage 5) and 6 (the
incremental engine, foundation stage 6) wait; the VISION lists them under Later.

## Sources the rules were ported from

The VISION held this table; the rules themselves live in TECHNICAL, which cites each source.

| Source (`../computenet`) | Rules |
|---|---|
| `demo/agora` | claim id by hash of canonical text, edges as claims, per-mille stances, DF-QuAD default, the semantics catalog, consensus and spread |
| `demo/deliberate` | canonical form, proposer rounds, sorting outcomes, first impressions, value of information, cruxes, sway, framing, budget |
| `demo/dialogue` | transcripts, extraction (rules and agent, recorded), provenance to utterances; here the extractor role and a transcript source |
