#!/usr/bin/env python3
"""Run S269's credential-free C5 and C8 provider contracts (TECHNICAL 5)."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT.parent / "work/S269"
DEV = Path("/workspace/watane/target/release/watane-dev")


def run(*args: str, cwd: Path, require_scripted: bool = False) -> None:
    environment = os.environ.copy()
    environment["PATH"] = str(DEV.parent) + os.pathsep + environment.get("PATH", "")
    environment["CARGO_HOME"] = "/workspace/.cargo"
    environment["RUSTUP_HOME"] = "/workspace/.rustup"
    if require_scripted:
        environment["REQUIRE_SCRIPTED_JUDGE"] = "1"
    with tempfile.TemporaryDirectory() as home:
        environment["WATANE_HOME"] = home
        environment["HOME"] = home
        subprocess.run(args, cwd=cwd, env=environment, check=True)


def ac1_cross_mod_contracts() -> None:
    # These are the owners' contract suites, run against the same local providers
    # configured for deliberation. No live agent plan or Jev key is used.
    with tempfile.TemporaryDirectory() as scratch:
        scratch = Path(scratch)
        agent = scratch / "agent-mock"
        judge = scratch / "system-one"
        ignored = shutil.ignore_patterns("target", "node_modules", ".git")
        shutil.copytree(FIXTURES / "agent-mock", agent, ignore=ignored)
        shutil.copytree(FIXTURES / "system-one", judge, ignore=ignored)
        run(str(DEV), "test", "--json", cwd=agent)
        run(str(DEV), "test", "--json", "--dir", "fake", cwd=judge)
        # The owner's preview suite checks real Jev against the scripted host.
        # It reports unavailable when this host lacks scripted-judge support.
        run("python3", "tests/preview_judge.py", cwd=judge, require_scripted=True)


if __name__ == "__main__":
    ac1_cross_mod_contracts()
    print("ac1_cross_mod_contracts: passed")
