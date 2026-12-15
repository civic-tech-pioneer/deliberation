# deliberation: where things are, for agents

A capability: argument maps on any subject, explored by people and agent roles; credence, value of information and cruxes. Capability first: an interface for pages, other mods and agents, plus a page to manage, inspect and use what it holds. It reads no other capability.

Part of the collective-capabilities stack in the watane-mods collection:
`attitudes` (L1, L2), `rating`, `ranking`, `deliberation` (L3), `triage`,
`slots`, `match` (L4). Siblings are checked out beside this repository
(`../<name>`); the order of work for all of them is
`../attitudes/design/VISION.md`.

## Find the right document

| You need | Read |
|---|---|
| Why, what comes first, non-goals | `design/VISION.md` |
| What it does, journeys; which capability owns what | `design/FUNCTIONAL.md` (an index) |
| How, by section number: where each section lives | `design/TECHNICAL.md` (an index) |
| The map: questions, stances, judges, rounds, transcripts, worklist, interface, page | `design/map/` (VISION, FUNCTIONAL, TECHNICAL sections 1, 4 to 8) |
| Credence, the answer, the semantics catalog, value of information, cruxes | `design/credence/` (VISION, FUNCTIONAL, TECHNICAL sections 2, 3) |
| Why each rule is the way it is | `design/LOG.md`, `design/NOTES.md` (records) |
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
- **Open questions** are the `Q<n>` items in `design/map/TECHNICAL.md` (section 7). Those
  that go against a vision or weaken a security check are the human's; a
  slice that depends on one waits for the answer.
- **Contracts:** the three `design/` files, those of each capability folder, and this one. Records: `design/LOG.md`, `design/NOTES.md`, `factory/`.

## Architecture

A watane mod, like the others of the collection: a Rust logic part built to Wasm, a page, and a WIT
world between them. `watane-dev new` and the guide in its template (`AGENTS.md` of a new mod) say
how each part works; the template's rules hold here.

| Path | What | Shipped |
|---|---|---|
| `mod.toml` | name and summary | yes |
| `wit/world.wit` | the contract: the calls and events the mod offers, the providers it imports | yes |
| `logic/` | Rust (edition 2024), `crate-type = ["cdylib"]`, only `Cargo.toml`, `Cargo.lock`, `src/**/*.rs`; crates only from watane-dev's allowlist | yes |
| `tests/*.json` | contract tests, run by `watane-dev test` | yes |
| `ui-src/` | the page's source: SolidJS, TypeScript (strict), Vite, Vitest | no |
| `ui/` | the built page, committed: `npm run build` in `ui-src/` writes it; script files only, no inline script, no CDN | yes |
| `check.sh`, `rust-toolchain.toml`, `rustfmt.toml`, `clippy.toml`, `.cargo/`, `deny.toml` | the guardrails below | no |

Start the logic, the WIT world and the page when the first story needs them, not before.

## Rules

- **The gate is `./check.sh`.** Run it before every push; it is what CI and the factory run.
  **Accepted risk R1.3:** it requires sibling checkouts of `attitudes`, `agentic-harness` and
  `system-one`; a repo-only worktree stops at the attitudes prerequisite in `check.sh`.
  The agent mock and judge fake are needed for the cross-mod and live C4 checks. This local
  prerequisite remains until watane-mods#22 provisions siblings. The gate checks Markdown links,
  copied C1 aggregate and UI contracts, nightly rustfmt, clippy with watane's lint set and
  `-D warnings`, `cargo deny` when installed, `watane-dev doctor` and `test`, both cross-mod and
  live C4 contract scripts, and the page's typecheck, tests and build with an unchanged `ui/`.
- **The live preview:** `python3 scripts/preview.py` (with the sibling checkouts above) registers the
  agent mock once for this mod and once for `attitudes`, starts `watane-dev serve` and prints the page
  URL; `python3 scripts/preview.py --stop` stops it. The live C4 check starts it the same way.
- **Lints live in `.cargo/config.toml`**, because watane-dev refuses a `[lints]` table in
  `logic/Cargo.toml`. Never silence one with `#[allow]` without a reason (`#[expect(..., reason = "...")]`).
- **Nothing of the mod runs natively:** no build script, procedural macro, `logic/.cargo/` or toolchain
  file in `logic/`; watane-dev refuses them, because whoever builds or derives the mod would run them.
- **Rust style:** Google Rust style (the `google-rust-style` skill); no `unwrap` outside tests; errors
  are values, and a call that fails returns them in its WIT `result`.
- **Every source file starts with a `//!` line** (`.rs`) or a `/** ... */` line (`.ts`, `.tsx`): what it
  is for, and the TECHNICAL section that owns it (numbers are unique across `design/`).
- **Tests:** unit tests in a `#[cfg(test)] mod tests` beside the code (`logic/` holds no other test
  folder); contract tests in `tests/*.json`; page tests beside their component in `ui-src/`.
- **The page** reaches its logic only through `watane.call` and `watane.on` (`/watane.js`), and is built
  from the shared UI kit of `../attitudes` once it exists (`../attitudes/design/store/TECHNICAL.md` section 6).
