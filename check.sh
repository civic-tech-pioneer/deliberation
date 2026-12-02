#!/bin/sh
# check.sh: this repository's whole gate, runnable by anyone from a clone with plain cargo, npm and
# watane-dev; the factory's gate calls it too (factory/config.toml). It checks what exists and skips
# the rest, so it passes on a repository that has only its specs.
set -eu
cd "$(dirname "$0")"
step() { echo "== $*"; "$@"; }
[ -f .claude/factory/check-docs.sh ] && step sh .claude/factory/check-docs.sh
# The C1 source and UI kit are copied contracts; check them when its checkout is beside us.
if [ -f ../attitudes/scripts/copy-agg.py ]; then
  step python3 ../attitudes/scripts/copy-agg.py aa6f6a256ffaffc4c151b80a01706a7fee025747 . --blob b6bdcd408ea7d53b6387d45fe404c495a5396bbe --check
  step python3 ../attitudes/scripts/copy-ui-kit.py ui-src --check
fi
if [ -f logic/Cargo.toml ]; then
  step cargo +nightly fmt --manifest-path logic/Cargo.toml --check  # nightly: rustfmt.toml options
  step cargo clippy --manifest-path logic/Cargo.toml --all-targets -- -D warnings
  if command -v cargo-deny >/dev/null; then
    step cargo deny --manifest-path logic/Cargo.toml check bans licenses sources
  else echo "== cargo-deny not installed: skipped"; fi
fi
if [ -f wit/world.wit ]; then
  rm -rf ui-src/node_modules  # watane-dev rejects npm executable symlinks while scanning the mod
  WATANE_HOME=$(mktemp -d); export WATANE_HOME; trap 'rm -rf "$WATANE_HOME"' EXIT  # never the real home
  step watane-dev doctor --json
  step watane-dev test --json
  # Live C4 contracts need the local C1/C5/C8 provider fixtures as well as watane-dev.
  if [ -f ../work/S269/attitudes/mod.toml ] && [ -f ../work/S269/agent-mock/mod.toml ] && [ -f ../work/S269/system-one/mod.toml ]; then
    step python3 scripts/c4_contracts.py
  fi
fi
if [ -f ui-src/package.json ]; then
  ( cd ui-src && step npm ci && step npm run typecheck && step npm test && step npm run build )
  step git diff --exit-code -- ui  # the built page is committed: a stale ui/ fails
fi
echo "check.sh: ok"
