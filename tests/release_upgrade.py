"""Published 0.2.0 pair and consumer on a kept home (TECHNICAL 13)."""

import json
import shutil
import signal
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ATTITUDES = ROOT.parent / 'attitudes'
AGENT = ROOT.parent / 'agentic-harness/mock'
JUDGE = ROOT.parent / 'system-one/fake'
RUNNER = ATTITUDES / 'runner/target/debug/attitudes-release-runner'
PUBLISHED_DEL = '49a13ac8a606fc9ae808792f756e9979d76d1ecf'
PUBLISHED_ATT = '16a2c0de5734a6125f17f0d3cbc0ae8819293ba7'
OLD_CONSUMER = ROOT / 'tests/fixtures/release-upgrade/consumer'
LENS = {'voices': 'both', 'basis': 'both', 'dropped': []}


def command(*args: str, cwd: Path | None = None) -> str:
    result = subprocess.run(args, cwd=cwd, text=True, capture_output=True, timeout=600)
    assert result.returncode == 0, (args, result.stdout, result.stderr)
    return result.stdout.strip()


def copy_mod(source: Path, dest: Path) -> None:
    shutil.copytree(source, dest, ignore=shutil.ignore_patterns(
        '.git', 'target', 'node_modules', '.watane-dev.json', 'logic.wasm'))


def published(folder: Path, url: str, commit: str, name: str) -> Path:
    source = folder / f'{name}-source'
    source.mkdir()
    command('git', 'init', '-q', cwd=source)
    command('git', 'fetch', '--depth', '1', '--no-tags', url, commit, cwd=source)
    command('git', 'checkout', '-q', '--detach', 'FETCH_HEAD', cwd=source)
    assert command('git', 'rev-parse', 'HEAD', cwd=source).startswith(commit)
    dest = folder / name
    copy_mod(source, dest)
    return dest


def prepare(folder: Path) -> tuple[Path, Path, Path, Path, Path]:
    old_att = published(folder, 'https://github.com/civic-tech-pioneer/attitudes.git',
                        PUBLISHED_ATT, 'old-attitudes')
    old_del = published(folder, 'https://github.com/civic-tech-pioneer/deliberation.git',
                        PUBLISHED_DEL, 'old-deliberation')
    # The runner keeps a mod's installed identity by its package slug.
    for source, name in ((old_att, 'attitudes'), (old_del, 'deliberation')):
        dest = folder / name
        source.rename(dest)
    old_att, old_del = folder / 'attitudes', folder / 'deliberation'
    consumer = folder / 'deliberation-upgrade-probe'
    copy_mod(OLD_CONSUMER, consumer)
    deps = consumer / 'wit/deps'
    (deps / 'deliberation').mkdir(parents=True)
    for filename in ('world.wit', 'deliberation.wit'):
        shutil.copyfile(old_del / 'wit' / filename, deps / 'deliberation' / filename)
    shutil.copytree(old_del / 'wit/deps', deps, dirs_exist_ok=True)
    assert (deps / 'deliberation/deliberation.wit').read_bytes() == subprocess.check_output(
        ['git', '-C', str(ROOT), 'show', f'{PUBLISHED_DEL}:wit/deliberation.wit'])
    (old_att / '.watane-dev.json').write_text(json.dumps({
        'local_providers': {'agent': str(AGENT)}}))
    (old_del / '.watane-dev.json').write_text(json.dumps({
        'local_providers': {'attitudes': str(old_att), 'agent': str(AGENT), 'system-one': str(JUDGE)}}))
    (consumer / '.watane-dev.json').write_text(json.dumps({
        'local_providers': {'deliberation': str(old_del)}}))
    current_att = folder / 'current-attitudes'
    current_del = folder / 'current-deliberation'
    copy_mod(ATTITUDES, current_att)
    copy_mod(ROOT, current_del)
    (current_att / '.watane-dev.json').write_text(json.dumps({
        'local_providers': {'agent': str(AGENT)}}))
    (current_del / '.watane-dev.json').write_text(json.dumps({
        'local_providers': {'attitudes': str(current_att), 'agent': str(AGENT),
                            'system-one': str(JUDGE)}}))
    for mod in (AGENT, JUDGE, old_att, old_del, consumer, current_att, current_del):
        command('watane-dev', 'test', '--dir', str(mod))
    return old_att, old_del, consumer, current_att, current_del


def start(mode: str, home: Path, folders: list[Path]):
    process = subprocess.Popen([str(RUNNER), '--identity', mode, '--home', str(home),
                                *map(str, folders)], cwd=ATTITUDES,
                               stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    line = process.stdout.readline()
    if not line:
        raise RuntimeError(f'runner exited: {process.stderr.read()}')
    return process, json.loads(line)


def stop(process) -> None:
    process.send_signal(signal.SIGTERM)
    out, err = process.communicate(timeout=15)
    assert process.returncode == 0, (process.returncode, out, err)


def mod(ready: dict, slug: str) -> dict:
    matches = [row for row in ready['mods'] if row['identity'].endswith('/' + slug)]
    assert len(matches) == 1, (slug, ready['mods'])
    return matches[0]


def call(ready: dict, item: dict, name: str, args: dict):
    port = ready['port']
    request = urllib.request.Request(
        f'http://127.0.0.1:{port}/call',
        json.dumps({'fn': name, 'args': args}).encode(),
        headers={'Host': f"{item['local']}.localhost:{port}",
                 'Origin': item['url'].rstrip('/'), 'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(request, timeout=30))['value']


def ok(ready: dict, item: dict, name: str, args: dict):
    result = call(ready, item, name, args)
    assert 'ok' in result, (name, result)
    return result['ok']


def saved(ready: dict, owner: dict, delib: dict, space: str, question: str, root: str) -> dict:
    identity = delib['identity']
    return {
        'access': ok(ready, owner, 'owner.access', {'space': space}),
        'current': ok(ready, owner, 'api.current', {
            'space': space, 'kinds': [f'{identity}#deliberation.raise',
                                      f'{identity}#deliberation.stance'], 'subjects': None}),
        'drafts': ok(ready, owner, 'api.drafts', {'space': space}),
        'roles': ok(ready, owner, 'api.roles', {'space': space}),
        'list': ok(ready, delib, 'api.list', {'space': space}),
        'map': ok(ready, delib, 'api.map', {'space': space, 'question': question, 'lens': LENS}),
        'inspect': ok(ready, delib, 'api.inspect', {'space': space, 'node': root, 'lens': LENS}),
    }


def check(mode: str, folder: Path, old_att: Path, old_del: Path, consumer: Path,
          current_att: Path, current_del: Path) -> None:
    home = folder / f'{mode}-home'
    space = f'published-upgrade-{mode}'
    first, ready = start(mode, home, [AGENT, JUDGE, old_att, old_del, consumer])
    try:
        owner, delib, probe = (mod(ready, name) for name in
                               ('attitudes', 'deliberation', 'deliberation-upgrade-probe'))
        assert owner['change'] == delib['change'] == 'new'
        opening = {'space': space, 'subject': None,
                   'question': 'Should the town add shade trees?', 'positions': ['Yes', 'No']}
        first_open = call(ready, delib, 'api.open', opening)
        assert first_open == {'err': 'not_granted'}, first_open
        access = ok(ready, owner, 'owner.access', {'space': space})
        row = next(item for item in access if item['identity'] == delib['identity'])
        ok(ready, owner, 'owner.approve', {
            'space': space, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes']})
        question = ok(ready, delib, 'api.open', opening)
        root = ok(ready, delib, 'api.list', {'space': space})[0]['roots'][0]
        claim = ok(ready, delib, 'api.raise-claim', {'space': space, 'question': question,
            'text': 'Shade cools the street', 'target': root, 'polarity': 'support', 'mode': 'own'})
        draft = ok(ready, delib, 'api.stance', {'space': space, 'node': root,
            'per-mille': 720, 'basis': 'opinion', 'mode': 'draft'})
        ok(ready, owner, 'owner.enable-role', {'space': space,
            'identity': delib['identity'], 'name': 'proposer-claim', 'enabled': True})
        before = saved(ready, owner, delib, space, question, root)
        assert claim in {row['id'] for row in before['map']['nodes']}
        assert draft in {row['id'] for row in before['drafts']}
        assert any(row['name'] == 'proposer-claim' and row['enabled'] for row in before['roles'])
        assert call(ready, probe, 'probe.list-count', {'space': space}) == '1'
    finally:
        stop(first)

    second, ready = start(mode, home, [AGENT, JUDGE, current_att, current_del, consumer])
    try:
        owner2, delib2, probe2 = (mod(ready, name) for name in
                                  ('attitudes', 'deliberation', 'deliberation-upgrade-probe'))
        assert owner2['identity'] == owner['identity'] and owner2['change'] == 'update'
        assert delib2['identity'] == delib['identity'] and delib2['change'] == 'update'
        assert probe2['identity'] == probe['identity']
        assert saved(ready, owner2, delib2, space, question, root) == before
        assert call(ready, probe2, 'probe.list-count', {'space': space}) == '1'
        assert delib2['identity'] not in ok(ready, owner2, 'owner.self-state-access', {'space': space})
        # A pre-update approval does not grant the new direct page voice.
        refused = call(ready, delib2, 'api.stance', {'space': space, 'node': root,
            'per-mille': 700, 'basis': 'opinion', 'mode': 'own'})
        assert refused == {'err': 'self_state_not_granted'}, refused
        ok(ready, owner2, 'owner.allow-self-state', {
            'space': space, 'identity': delib2['identity']})
        assert delib2['identity'] in ok(ready, owner2, 'owner.self-state-access', {'space': space})
        assert 'ok' in call(ready, delib2, 'api.stance', {'space': space, 'node': root,
            'per-mille': 700, 'basis': 'opinion', 'mode': 'own'})
        print(f'{mode}: published home and old consumer retained', flush=True)
    finally:
        stop(second)


def main() -> None:
    assert RUNNER.is_file(), f'build runner first: {RUNNER}'
    with tempfile.TemporaryDirectory(prefix='.release-upgrade-', dir=ROOT.parent) as scratch:
        folder = Path(scratch)
        old_att, old_del, consumer, current_att, current_del = prepare(folder)
        for mode in ('local', 'shared'):
            check(mode, folder, old_att, old_del, consumer, current_att, current_del)


if __name__ == '__main__':
    main()
