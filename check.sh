#!/bin/sh
# check.sh: this repository's whole gate, runnable by anyone from a clone with cargo, nightly rustfmt,
# Python 3, git, npm and
# watane-dev and sibling attitudes, agentic-harness and system-one checkouts
# (the latter two supply the mock agent and judge fake for cross-mod and live C4 checks);
# the factory's gate calls it too (factory/config.toml).
set -eu
cd "$(dirname "$0")"
# Keep the selected watane-dev release ahead of an older Cargo-bin install.
if [ -n "${WATANE_DEV_BIN_DIR:-}" ]; then
  PATH="$WATANE_DEV_BIN_DIR:$PATH"; export PATH
fi
step() { echo "== $*"; "$@"; }
[ -f .claude/factory/check-docs.sh ] && step sh .claude/factory/check-docs.sh
# The C1 source and UI kit are copied contracts; the attitudes checkout is required.
test -f ../attitudes/scripts/copy-agg.py || { echo 'missing attitudes checkout' >&2; exit 1; }
step python3 ../attitudes/scripts/copy-agg.py 668e1c6e4d2a86706c758c3506c8afd86027c7a5 . --blob b6bdcd408ea7d53b6387d45fe404c495a5396bbe --check
step python3 ../attitudes/scripts/copy-ui-kit.py ui-src --check
step python3 tests/package_consistency.py
step python3 -B -m unittest discover -s scripts -p 'test_*.py'
step python3 scripts/check_identity_names.py
if [ -f logic/Cargo.toml ]; then
  step cargo +nightly fmt --manifest-path logic/Cargo.toml --check  # nightly: rustfmt.toml options
  test -f ../watane/dev/durable/Cargo.toml || { echo 'missing watane checkout' >&2; exit 1; }
  ( lock_saved=$(mktemp); cp logic/Cargo.lock "$lock_saved"
    trap 'cp "$lock_saved" logic/Cargo.lock; rm -f "$lock_saved"' EXIT
    step cargo clippy --manifest-path logic/Cargo.toml --all-targets --config 'patch.crates-io.watane-durable.path="../watane/dev/durable"' -- -D warnings )
  if command -v cargo-deny >/dev/null; then
    step cargo deny --manifest-path logic/Cargo.toml check bans licenses sources
  else echo "== cargo-deny not installed: skipped"; fi
fi
if [ -f wit/world.wit ]; then
  rm -rf ui-src/node_modules  # watane-dev rejects npm executable symlinks while scanning the mod
  WATANE_HOME=$(mktemp -d); export WATANE_HOME; trap 'rm -rf "$WATANE_HOME"' EXIT  # never the real home
  step watane-dev doctor --json
  step python3 scripts/c1_sp_contracts.py
  step watane-dev test --json
  test -f ../agentic-harness/mock/mod.toml || { echo 'missing agent mock checkout' >&2; exit 1; }
  test -f ../system-one/fake/mod.toml || { echo 'missing judge fake checkout' >&2; exit 1; }
  step python3 scripts/ac1_cross_mod_contracts.py
  step python3 scripts/c4_contracts.py
  if [ -n "$(git status --porcelain -- logic wit ui mod.toml)" ]; then
    echo '== S630 origin-store regression uses HEAD; uncommitted logic/, wit/, ui/ or mod.toml edits are not included'
  fi
  step python3 scripts/regress_S630_origin_store.py
  step python3 scripts/regress_S558_run_demo_never_raw_409.py
  step python3 scripts/regress_S563_open_never_raw_409.py
  # S648's pinned signed-release runner covers local and two publisher modes.
  step cargo test --manifest-path ../attitudes/runner/Cargo.toml --locked --quiet
  step cargo build --manifest-path ../attitudes/runner/Cargo.toml --locked --quiet
  step python3 scripts/s651_published_served.py
fi
if [ -f ui-src/package.json ]; then
  ( cd ui-src && step npm ci && step npm run typecheck && step npm test && {
      if [ -z "${CHROMIUM_PATH:-}" ] && ! command -v chromium >/dev/null && ! command -v google-chrome >/dev/null; then
        step npx playwright install --with-deps chromium
      fi
      step npm run test:regress-s380-layout && step npm run build
    } )
  step git diff --exit-code -- ui  # the built page is committed: a stale ui/ fails
fi
echo "check.sh: ok"
