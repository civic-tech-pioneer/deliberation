#!/usr/bin/env python3
"""Verify the pinned C1 aggregate copy and lens contract (TECHNICAL 1, 2)."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ATTITUDES = ROOT.parent / "attitudes"
COMMIT = "aa6f6a256ffaffc4c151b80a01706a7fee025747"
BLOB = "b6bdcd408ea7d53b6387d45fe404c495a5396bbe"
SOURCE = "attitudes-agg/src/lib.rs"
COPY = ROOT / "logic/src/attitudes_agg/mod.rs"


def git(*args: str) -> bytes:
    return subprocess.check_output(["git", "-C", str(ATTITUDES), *args])


def ac1_aggregate_copy() -> None:
    assert git("rev-parse", "origin/main").decode().strip() == COMMIT
    assert git("rev-parse", f"{COMMIT}:{SOURCE}").decode().strip() == BLOB
    source = git("show", f"{COMMIT}:{SOURCE}")
    first, rest = source.split(b"\n", 1)
    expected = (
        first + b"\n// Copied verbatim from attitudes " + COMMIT.encode()
        + b":" + SOURCE.encode() + b" (blob " + BLOB.encode() + b")\n" + rest
    )
    assert COPY.read_bytes() == expected, "aggregate copy differs from pinned source"
    # The copied contract exposes the parameters the deliberation WIT lens carries.
    for token in (
        b"pub enum Selection", b"People,", b"Agents,", b"Both,",
        b"pub enum Basis", b"Opinion,", b"Assessment,",
        b"pub weights: BTreeMap<String, u32>",
        b"pub dropped_authors: BTreeSet<String>",
        b".get(&attitude.voice)", b".or_else(|| self.weights.get(&attitude.author))",
    ):
        assert token in source, f"lens parameter missing: {token.decode()}"


if __name__ == "__main__":
    ac1_aggregate_copy()
    print("ac1_aggregate_copy: passed")
