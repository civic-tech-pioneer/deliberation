"""Check release package and pinned provider copies (TECHNICAL 9, 10, 13)."""

import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WIT = ROOT / 'wit'
WORKFLOW = (ROOT / '.github/workflows/factory-ci.yml').read_text()
RUNNER = (ROOT / 'scripts/s651_published_served.py').read_text()


def package(path: Path) -> str:
    match = re.search(r'^package (\S+);', path.read_text(), re.M)
    assert match, path
    return match.group(1)


def main() -> None:
    own = package(WIT / 'world.wit')
    assert own == package(WIT / 'deliberation.wit')
    assert own.startswith('mods:deliberation@')
    provider = package(WIT / 'deps/attitudes/attitudes.wit')
    assert provider == package(WIT / 'deps/attitudes/world.wit')
    assert provider.startswith('mods:attitudes@')
    world = (WIT / 'world.wit').read_text()
    assert f'import {provider.replace("@", "/api@")};' in world
    assert f'export {provider.replace("@", "/changes@")};' in world
    for slug, interface, version in (
        ('agent', 'sessions', package(WIT / 'deps/agent/world.wit')),
        ('system-one', 'judge', package(WIT / 'deps/system-one/world.wit')),
    ):
        assert f'import {version.replace("@", f"/{interface}@")};' in world, slug
    pin = re.search(r"^PIN = '([0-9a-f]{40})'$", RUNNER, re.M)
    assert pin
    checkout_lines = WORKFLOW.count('repository: civic-tech-pioneer/attitudes')
    checkout_refs = re.findall(
        r'(?m)^\s*repository: civic-tech-pioneer/attitudes\n'
        r'\s*path: attitudes\n\s*ref: ([0-9a-f]{40})$', WORKFLOW)
    assert checkout_lines > 0 and len(checkout_refs) == checkout_lines
    assert all(ref == pin.group(1) for ref in checkout_refs), checkout_refs
    for filename in ('attitudes/attitudes.wit', 'attitudes/world.wit',
                     'wasi-random/random.wit'):
        provider_file = filename.split('/', 1)[1]
        source_path = ('wit/deps/' + filename if filename.startswith('wasi-')
                       else 'wit/' + provider_file)
        source = subprocess.check_output(
            ['git', '-C', str(ROOT.parent / 'attitudes'), 'show',
             f'{pin.group(1)}:{source_path}'])
        assert (WIT / 'deps' / filename).read_bytes() == source
    # The consumer world names only the exports it imports; provider interfaces are copied whole.
    for filename in ('judge.wit', 'activity.wit'):
        source = subprocess.check_output([
            'git', '-C', str(ROOT.parent / 'system-one'), 'show',
            f'c8e6ae95545132af81def5d155f5d12eed7613ea:wit/{filename}'])
        assert (WIT / 'deps/system-one' / filename).read_bytes() == source
    agent_source = subprocess.check_output([
        'git', '-C', str(ROOT.parent / 'agentic-harness'), 'show',
        '919932212bdc303db56ef6267b1615b942960e38:mock/wit/world.wit']).decode()
    agent_copy = (WIT / 'deps/agent/world.wit').read_text()
    for interface in ('sessions', 'owner-reader'):
        pattern = rf'(?ms)^interface {interface} \{{\n.*?^\}}'
        source_match = re.search(pattern, agent_source)
        copy_match = re.search(pattern, agent_copy)
        assert source_match and copy_match and source_match.group() == copy_match.group(), interface


if __name__ == '__main__':
    main()
