# S269 BLOCKED: C8 verdict cannot enter C1 as a judge role

The approved C4 design is on this branch. S269 outcome 3 requires a C8 Jev
verdict to become an attitudes assessment in a labelled judge role voice,
using attitudes' role pattern. The C1 contract on attitudes main has no path
for that value:

- `api.state` and `api.draft` require a mod caller's `voice` to equal
  `agent:<calling capability identity>` (`attitudes/logic/src/lib.rs`,
  `validate_voice`). Passing `agent:<identity>/judge/jev` returns
  `invalid_voice`.
- `api.run-role` starts a tool-less C5 session. `api.complete-role` takes its
  value only from that session's final agent message and then writes the
  role voice (`attitudes/logic/src/lib.rs`, `run_role`, `complete_role`). A C8
  `judge.poll` verdict cannot be supplied to it. A C5 session cannot call C8
  because this role is tool-less.
- Merely renaming `agent:<identity>` in the page would misstate the stored
  voice, and a copied C8 answer through a fabricated C5 session would lose
  the required provenance and role boundary.

## Deputy question

May C1 add an owner-checked external role completion operation that accepts a
C8 result as the role's value, verifies the role is enabled for the space and
its declared output kind, and stamps `agent:<identity>/judge/jev` plus C8
request provenance? **Recommended.** It preserves the approved C4 API and
C1's authority checks. Cost to undo: a C1 interface version and migration of
role attitudes after consumers use it.

Alternative: rule that a C8 impression is stored in the plain capability
voice `agent:<identity>` and the page labels its source as Jev using
provenance. This needs no C1 change, but does not meet the stated judge role
voice or attitudes role pattern; changing it later would migrate existing
attitudes and alter lens/drop identity semantics.

The first choice is a cross-project public interface and authorization
boundary. This build team cannot decide it in deliberation. No judge code
will be built against an invented C1 operation. The independent WIT and mod
skeleton work is committed; downstream tasks wait for this ruling.
