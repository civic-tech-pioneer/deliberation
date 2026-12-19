#!/usr/bin/env python3
"""Exercise C1-SP against the checked-out real attitudes provider (TECHNICAL 5)."""

from pathlib import Path
import json
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PROVIDER = ROOT.parent / 'attitudes'


def main():
    contract = (PROVIDER / 'wit/attitudes.wit').read_text()
    assert 'changed-spaces: async func(marker: option<string>)' in contract, 'C1-SP provider build missing'
    mock = ROOT.parent / 'agentic-harness/mock'
    assert (mock / 'mod.toml').exists(), 'scripted agent provider missing'
    with tempfile.TemporaryDirectory(prefix='.s595-c1-sp-', dir=ROOT.parent) as scratch:
        provider = Path(scratch) / 'attitudes'
        shutil.copytree(PROVIDER, provider, ignore=shutil.ignore_patterns(
            '.git', 'target', 'node_modules', '.watane-dev.json', 'logic.wasm'))
        (provider / '.watane-dev.json').write_text(json.dumps({
            'local_providers': {'agent': str(mock)}
        }))
        (provider / 'tests/fixtures/consumer/.watane-dev.json').write_text(json.dumps({
            'local_providers': {'attitudes': str(provider)}
        }))
        subprocess.run(['watane-dev', 'test', '--json', '--dir', str(provider)], check=True)
        subprocess.run(['python3', str(provider / 'tests/conformance.py')], cwd=provider, check=True)


if __name__ == '__main__':
    main()
