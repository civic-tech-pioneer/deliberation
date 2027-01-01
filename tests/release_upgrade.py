"""Published 0.2.0 pair and consumer on a kept home (TECHNICAL 13)."""

import argparse
import json
import shutil
import signal
import subprocess
import tarfile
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
WRITER = ROOT / 'tests/fixtures/release-upgrade/writer'
LENS = {'voices': 'both', 'basis': 'both', 'dropped': []}


def command(*args: str, cwd: Path | None = None) -> str:
    result = subprocess.run(args, cwd=cwd, text=True, capture_output=True, timeout=600)
    assert result.returncode == 0, (args, result.stdout, result.stderr)
    return result.stdout.strip()


def copy_mod(source: Path, dest: Path) -> None:
    shutil.copytree(source, dest, ignore=shutil.ignore_patterns(
        '.git', 'target', 'node_modules', '.watane-dev.json', 'logic.wasm'))


def published(folder: Path, url: str, commit: str, name: str, local: Path) -> Path:
    source = folder / f'{name}-source'
    source.mkdir()
    present = subprocess.run(['git', 'cat-file', '-e', f'{commit}^{{commit}}'],
                             cwd=local, capture_output=True).returncode == 0
    if present:
        archive = folder / f'{name}.tar'
        command('git', 'archive', '--format=tar', '-o', str(archive), commit, cwd=local)
        with tarfile.open(archive) as contents:
            contents.extractall(source, filter='data')
        archive.unlink()
    else:
        command('git', 'init', '-q', cwd=source)
        command('git', 'fetch', '--depth', '1', '--no-tags', url, commit, cwd=source)
        command('git', 'checkout', '-q', '--detach', 'FETCH_HEAD', cwd=source)
        assert command('git', 'rev-parse', 'HEAD', cwd=source) == commit
    dest = folder / name
    copy_mod(source, dest)
    return dest


def prepare(folder: Path) -> tuple[Path, Path, Path, Path, Path, Path]:
    old_att = published(folder, 'https://github.com/civic-tech-pioneer/attitudes.git',
                        PUBLISHED_ATT, 'old-attitudes', ATTITUDES)
    old_del = published(folder, 'https://github.com/civic-tech-pioneer/deliberation.git',
                        PUBLISHED_DEL, 'old-deliberation', ROOT)
    # The runner keeps a mod's installed identity by its package slug.
    for source, name in ((old_att, 'attitudes'), (old_del, 'deliberation')):
        dest = folder / name
        source.rename(dest)
    old_att, old_del = folder / 'attitudes', folder / 'deliberation'
    writer = folder / 'upgrade-writer'
    copy_mod(WRITER, writer)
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
    (writer / '.watane-dev.json').write_text(json.dumps({
        'local_providers': {'attitudes': str(old_att)}}))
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
    for mod in (AGENT, JUDGE, old_att, old_del, consumer, writer, current_att, current_del):
        command('watane-dev', 'test', '--dir', str(mod))
    return old_att, old_del, consumer, writer, current_att, current_del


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


def check_local(folder: Path, old_att: Path, old_del: Path, consumer: Path,
                current_att: Path, current_del: Path, screenshot: Path | None) -> None:
    mode = 'local'
    home = folder / 'local-home'
    space = 'published-upgrade-local'
    first, ready = start(mode, home, [AGENT, JUDGE, old_att, old_del, consumer])
    try:
        owner, delib, probe = (mod(ready, name) for name in
                               ('attitudes', 'deliberation', 'deliberation-upgrade-probe'))
        assert owner['change'] == delib['change'] == 'new'
        opening = {'space': space, 'subject': None,
                   'question': 'Should the town add shade trees?', 'positions': ['Yes', 'No']}
        first_open = call(ready, delib, 'api.open', opening)
        assert first_open == {'err': 'not_granted'}, first_open
        old_refusal = call(ready, probe, 'probe.open-refusal', {'space': space})
        assert old_refusal == 'error:provide_exactly_one_subject_or_question', old_refusal
        access = ok(ready, owner, 'owner.access', {'space': space})
        row = next(item for item in access if item['identity'] == delib['identity'])
        ok(ready, owner, 'owner.approve', {
            'space': space, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes']})
        question = ok(ready, delib, 'api.open', opening)
        root = ok(ready, delib, 'api.list', {'space': space})[0]['roots'][0]
        claim = ok(ready, delib, 'api.raise-claim', {'space': space, 'question': question,
            'text': 'Shade cools the street', 'target': root, 'polarity': 'support', 'mode': 'own'})
        draft = ok(ready, delib, 'api.stance', {'space': space, 'node': claim,
            'per-mille': 720, 'basis': 'opinion', 'mode': 'draft'})
        kept = ok(ready, delib, 'api.stance', {'space': space, 'node': root,
            'per-mille': 650, 'basis': 'opinion', 'mode': 'draft'})
        stance = ok(ready, delib, 'api.stance', {'space': space, 'node': root,
            'per-mille': 610, 'basis': 'opinion', 'mode': 'own'})
        ok(ready, owner, 'owner.enable-role', {'space': space,
            'identity': delib['identity'], 'name': 'proposer-claim', 'enabled': True})
        before = saved(ready, owner, delib, space, question, root)
        assert claim in {row['id'] for row in before['map']['nodes']}
        assert draft in {row['id'] for row in before['drafts']}
        assert kept in {row['id'] for row in before['drafts']}
        assert stance in {row['id'] for row in before['current']}
        assert any(row['name'] == 'proposer-claim' and row['enabled'] for row in before['roles'])
        assert all(before[key] for key in ('access', 'current', 'drafts', 'roles', 'list'))
        assert before['map']['nodes'] and before['inspect']['entries']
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
        new_refusal = call(ready, probe2, 'probe.open-refusal', {'space': space})
        assert new_refusal == old_refusal, (old_refusal, new_refusal)
        assert delib2['identity'] not in ok(ready, owner2, 'owner.self-state-access', {'space': space})
        # A pre-update approval does not grant the new direct page voice.
        refused = call(ready, delib2, 'api.stance', {'space': space, 'node': root,
            'per-mille': 700, 'basis': 'opinion', 'mode': 'own'})
        assert refused == {'err': 'self_state_not_granted'}, refused
        ok(ready, owner2, 'owner.confirm', {'space': space, 'decisions': [
            {'id': draft, 'action': 'confirm', 'value': None}]})
        claim_target = ok(ready, delib2, 'api.stance-target', {'space': space, 'node': claim})
        confirmed = ok(ready, owner2, 'api.current', {'space': space,
            'kinds': [f"{delib2['identity']}#deliberation.stance"], 'subjects': None})
        assert any(row['voice'] == 'self' and row['value'] == list((720).to_bytes(2, 'little'))
                   and row['subject'] == claim_target['subject']
                   and row['prov']['source'] == f'agent-assisted:{draft}'
                   for row in confirmed), confirmed
        assert [row['id'] for row in ok(ready, owner2, 'api.drafts', {'space': space})] == [kept]
        check_older_approval_page(ready, owner2, delib2, space, root, screenshot)
        root_target = ok(ready, delib2, 'api.stance-target', {'space': space, 'node': root})
        kind = f"{delib2['identity']}#deliberation.stance"
        root_current = ok(ready, owner2, 'api.current', {'space': space,
            'kinds': [kind], 'subjects': [root_target['subject']]})
        assert [row['value'] for row in root_current if row['voice'] == 'self'] == [
            list((700).to_bytes(2, 'little'))], root_current
        ok(ready, owner2, 'owner.confirm', {'space': space, 'decisions': [
            {'id': kept, 'action': 'confirm', 'value': None}]})
        root_current = ok(ready, owner2, 'api.current', {'space': space,
            'kinds': [kind], 'subjects': [root_target['subject']]})
        assert [(row['value'], row['prov']['source']) for row in root_current
                if row['voice'] == 'self'] == [
            (list((650).to_bytes(2, 'little')), f'agent-assisted:{kept}')], root_current
        detail = ok(ready, delib2, 'api.inspect', {'space': space, 'node': root, 'lens': LENS})
        assert [row['per-mille'] for row in detail['entries']
                if row['voice'] == 'self' and row['kind'] == kind] == [650], detail
        print(f'{mode}: published home and old consumer retained', flush=True)
    finally:
        stop(second)



def check_older_approval_page(ready: dict, owner: dict, delib: dict,
                              space: str, root: str, screenshot: Path | None) -> None:
    """F-AGT-6: an old approval asks for new self consent on the real page."""
    from playwright.sync_api import sync_playwright

    kind = f"{delib['identity']}#deliberation.stance"
    target = ok(ready, delib, 'api.stance-target', {'space': space, 'node': root})
    before = ok(ready, owner, 'api.current',
                {'space': space, 'kinds': [kind], 'subjects': None})
    drafts = ok(ready, owner, 'api.drafts', {'space': space})
    assert drafts, 'a pre-update draft on the page node must stay pending'
    with sync_playwright() as playwright:
        system = Path('/usr/bin/chromium')
        browser = playwright.chromium.launch(
            executable_path=str(system) if system.is_file() else None,
            args=['--no-sandbox', '--host-resolver-rules=MAP *.localhost 127.0.0.1'])
        try:
            page = browser.new_page(viewport={'width': 1280, 'height': 900})
            page.goto(delib['url'])
            page.locator('#space').fill(space)
            page.get_by_role('button', name='Show deliberations').click()
            page.get_by_role('heading', name='Should the town add shade trees?').wait_for()
            page.get_by_role('button', name='Inspect and govern').first.click()
            page.locator('#stance-node').select_option(root)
            page.locator('#stance-value').fill('700')
            page.get_by_role('button', name='State your stance').click()
            alert = page.get_by_role('alert').filter(
                has_text="Deliberation can't state as you yet.")
            alert.get_by_text("Allow it on Attitudes, then try again.").wait_for()
            approval = alert.get_by_role('link', name='Open Attitudes for this space')
            assert 'attitudes.localhost' in approval.get_attribute('href')
            assert ok(ready, owner, 'api.current',
                      {'space': space, 'kinds': [kind], 'subjects': None}) == before
            assert ok(ready, owner, 'api.drafts', {'space': space}) == drafts
            if screenshot:
                screenshot.parent.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(screenshot), full_page=True)
            approval.click()
            page.get_by_role('heading', name='Attitudes', exact=True).wait_for()
            page.locator('#space').fill(space)
            page.get_by_role('button', name='Load space').click()
            row = page.locator('article').filter(
                has=page.get_by_role('heading', name=delib['identity'], exact=True))
            row.get_by_text('This mod can draft for you, but not state as you.').wait_for()
            row.get_by_role('button', name='Let it state as you').click()
            assert delib['identity'] in ok(ready, owner, 'owner.self-state-access',
                                           {'space': space})
            page.goto(delib['url'])
            page.locator('#space').fill(space)
            page.get_by_role('button', name='Show deliberations').click()
            page.get_by_role('button', name='Inspect and govern').first.click()
            page.locator('#stance-node').select_option(root)
            page.locator('#stance-value').fill('700')
            page.get_by_role('button', name='State your stance').click()
            page.get_by_role('status').filter(has_text='Your stance counts now.').wait_for()
            after = ok(ready, owner, 'api.current',
                       {'space': space, 'kinds': [kind], 'subjects': None})
            assert len(after) == len(before) + 1 and after[-1]['voice'] == 'self', after
            assert after[-1]['subject'] == target['subject'], after[-1]
            assert after[-1]['value'] == list((700).to_bytes(2, 'little')), after[-1]
            assert ok(ready, owner, 'api.drafts', {'space': space}) == drafts
        finally:
            browser.close()


def saved_publisher(ready: dict, owner: dict, writer: dict,
                    space: str, subject: str, score_kind: str) -> dict:
    return {
        'subject': ok(ready, owner, 'api.get', {'id': subject}),
        'current': ok(ready, owner, 'api.current',
                      {'space': space, 'kinds': [score_kind], 'subjects': [subject]}),
        'drafts': ok(ready, owner, 'api.drafts', {'space': space}),
        'roles': ok(ready, owner, 'api.roles', {'space': space}),
        'access': ok(ready, owner, 'owner.access', {'space': space}),
        'writer': call(ready, writer, 'probe.identity', {}),
    }


def check_shared(folder: Path, old_att: Path, old_del: Path, consumer: Path,
                 writer: Path, current_att: Path, current_del: Path) -> None:
    home = folder / 'shared-home'
    space = 'published-upgrade-shared'
    opening = {'space': space, 'subject': None,
               'question': 'Should the town add shade trees?', 'positions': ['Yes', 'No']}
    first, ready = start('shared', home, [AGENT, JUDGE, old_att, old_del, consumer, writer])
    try:
        owner, delib, probe, old_writer = (mod(ready, name) for name in
            ('attitudes', 'deliberation', 'deliberation-upgrade-probe', 'upgrade-writer'))
        assert owner['change'] == delib['change'] == 'new'
        assert owner['identity'].split('/')[0] == delib['identity'].split('/')[0]
        assert call(ready, probe, 'probe.ping', {}) is True
        assert call(ready, delib, 'api.open', opening) == {'err': 'kind_not_owned'}
        writer_id = old_writer['identity']
        assert call(ready, old_writer, 'probe.identity', {}) == writer_id
        ok(ready, old_writer, 'probe.declare', {})
        item_kind, score_kind = (f'{writer_id}#{name}' for name in
                                 ('subject.item', 'rating.score'))
        ok(ready, owner, 'owner.approve',
           {'space': space, 'identity': writer_id,
            'reads': [item_kind, score_kind], 'writes': [item_kind, score_kind]})
        subject, statement = ok(ready, old_writer, 'probe.write',
                                {'space': space}).split('|')
        before = saved_publisher(ready, owner, old_writer, space, subject, score_kind)
        assert before['subject']['id'] == subject
        assert any(row['id'] == statement for row in before['current'])
        assert any(row['identity'] == writer_id for row in before['access'])
        assert all(row['identity'] != delib['identity'] for row in before['access'])
    finally:
        stop(first)

    second, ready = start('shared', home,
                          [AGENT, JUDGE, current_att, current_del, consumer, writer])
    try:
        owner2, delib2, probe2, writer2 = (mod(ready, name) for name in
            ('attitudes', 'deliberation', 'deliberation-upgrade-probe', 'upgrade-writer'))
        assert owner2['identity'] == owner['identity'] and owner2['change'] == 'update'
        assert delib2['identity'] == delib['identity'] and delib2['change'] == 'update'
        assert writer2['identity'] == writer_id
        assert call(ready, probe2, 'probe.ping', {}) is True
        assert saved_publisher(ready, owner2, writer2, space, subject, score_kind) == before
        assert delib2['identity'] not in ok(ready, owner2, 'owner.self-state-access',
                                           {'space': space})
        assert call(ready, delib2, 'api.open', opening) == {'err': 'not_granted'}
        access = ok(ready, owner2, 'owner.access', {'space': space})
        row = next(item for item in access if item['identity'] == delib2['identity'])
        ok(ready, owner2, 'owner.approve',
           {'space': space, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes']})
        # Fresh approval already includes consent to state as the person.
        assert delib2['identity'] in ok(ready, owner2, 'owner.self-state-access',
                                        {'space': space})
        question = ok(ready, delib2, 'api.open', opening)
        root = ok(ready, delib2, 'api.list', {'space': space})[0]['roots'][0]
        claim = ok(ready, delib2, 'api.raise-claim',
                   {'space': space, 'question': question, 'text': 'Shade cools the street',
                    'target': root, 'polarity': 'support', 'mode': 'own'})
        stance = ok(ready, delib2, 'api.stance',
                    {'space': space, 'node': root, 'per-mille': 700,
                     'basis': 'opinion', 'mode': 'own'})
        ok(ready, owner2, 'owner.enable-role',
           {'space': space, 'identity': delib2['identity'],
            'name': 'proposer-claim', 'enabled': True})
        now = saved(ready, owner2, delib2, space, question, root)
        assert claim in {row['id'] for row in now['map']['nodes']}
        assert any(row['id'] == stance and row['voice'] == 'self' for row in now['current'])
        assert any(row['name'] == 'proposer-claim' and row['enabled'] for row in now['roles'])
        assert call(ready, probe2, 'probe.list-count', {'space': space}) == '1'
        print('shared: old writer data retained; old deliberation refused kind_not_owned; fresh approval works', flush=True)
    finally:
        stop(second)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--screenshot', type=Path)
    args = parser.parse_args()
    assert RUNNER.is_file(), f'build runner first: {RUNNER}'
    with tempfile.TemporaryDirectory(prefix='.release-upgrade-', dir=ROOT.parent) as scratch:
        folder = Path(scratch)
        old_att, old_del, consumer, writer, current_att, current_del = prepare(folder)
        check_local(folder, old_att, old_del, consumer, current_att, current_del,
                    args.screenshot)
        check_shared(folder, old_att, old_del, consumer, writer, current_att, current_del)


if __name__ == '__main__':
    main()
