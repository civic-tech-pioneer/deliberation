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

Two further outcome checks reach the same cross-project stop:

- The deliberation page calls C4, then C4 calls C1. C1 authenticates the
  immediate caller (`mod:<deliberation>`), and only the direct attitudes page
  may write `voice=self`. A person using deliberation's own page therefore
  cannot give the personal stance required by outcomes 1, 4 and 5. C1
  TECHNICAL 7 acknowledges this interim limit pending its interaction
  signature Q6. A draft followed by confirmation on the attitudes page is
  a different journey and does not satisfy this page's own stance action.
- C1 requires canonical kinds prefixed by the full capability identity,
  and every read and write kind must be declared and approved. An arbitrary
  external subject in `open` cannot be referenced without a grant for its
  kind. C1 `get` and `subject` both check that grant. This can be handled
  only for a known external kind, not yet for the unrestricted subject
  picker in outcome 1. Separately, Watane's direct crate allowlist is only
  `wit-bindgen`, `serde` and `serde_json`; TECHNICAL 1's Unicode NFC and
  BLAKE3 identity rules cannot use their standard crates. The current
  private lookup preserves simple case, spacing and terminal punctuation
  idempotency but is not the specified canonical identity.

## Deputy question

May the deputy put the missing C1/Watane contracts ahead of S269 and resume
this branch after they land? **Recommended.** C1 needs an owner-checked
external role completion operation that accepts a C8 result as the role's
value, verifies role enablement and output kind, and stamps
`agent:<identity>/judge/jev` with C8 request provenance. C1 and the host
need a checked interaction signature to let deliberation's own page write a
person's stance. The any-subject grant path and Watane's canonicalization
crate allowlist need a ruling or provider change too. This preserves the
approved C4 interface. Cost to undo: changing C1 authorization and voice
semantics after consumers store attitudes requires a C1 version and data
migration; allowlist changes are cheap before publication.

Alternative: narrow S269 to known subject kinds, a draft/confirm flow on the
attitudes page, and a C8 impression in plain capability voice labelled Jev
only in provenance. This needs fewer provider changes, but misses the stated
outcomes; restoring them later changes stored voice and identity semantics
and the page journey.

The first choice is a cross-project public interface and authorization
boundary. This build team cannot decide it in deliberation. No judge code
will be built against an invented C1 operation. The independent WIT, mod
skeleton, aggregate source, identity/write modules and page shell are on
this branch; downstream tasks wait for this ruling.

## Checked before pausing

`watane-dev` was built from Watane main and doctor passed. On source copies
from the providers' mains, `watane-dev test` passed C1 (20 contracts), C5
P12 mock (17), C8 fake (62) and real Jev mod (62). Deliberation's current
Rust tests and its preliminary one-case contract passed. With local provider
fixtures and a writable npm cache, `./check.sh` passed. This does not claim
S269 acceptance: C4 DF-QuAD golden map and idempotent-open contract tests,
the live map, cruxes, proposer and judge integration remain unbuilt. A clean
CI runner also needs reproducible local provider fixture setup before the
gate can validate this branch.
