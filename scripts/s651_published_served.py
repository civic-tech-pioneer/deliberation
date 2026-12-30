"""Signed-release C4/C1 check with the pinned Attitudes 0.2.1 provider.

Build the four mod folders and runner as described in ../attitudes/runner/README.md,
then run this script. The CI gate invokes it after those inputs are built.
"""

import json
import os
import shutil
import signal
import subprocess
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
ATTITUDES = Path(os.environ.get('S651_ATTITUDES_DIR', ROOT.parent / 'attitudes'))
PIN = '45ba0742f7e586480cf87bfd477e82aa612ff247'
RUNNER = ATTITUDES / 'runner/target/debug/attitudes-release-runner'
FOLDERS = [ROOT.parent / 'agentic-harness/mock', ROOT.parent / 'system-one/fake', ATTITUDES, ROOT]
LENS = {'voices': 'both', 'basis': 'both', 'dropped': []}


def call(ready, mod, name, args):
    port = ready['port']
    request = urllib.request.Request(
        f'http://127.0.0.1:{port}/call',
        json.dumps({'fn': name, 'args': args}).encode(),
        headers={'Host': f"{mod['local']}.localhost:{port}", 'Origin': mod['url'].rstrip('/'),
                 'Content-Type': 'application/json'},
    )
    return json.load(urllib.request.urlopen(request, timeout=30))['value']


def ok(ready, mod, name, args):
    result = call(ready, mod, name, args)
    assert 'ok' in result, (name, result)
    return result['ok']


def one(rows, predicate):
    found = [row for row in rows if predicate(row)]
    assert len(found) == 1, rows
    return found[0]


def approve(ready, owner, consumer, space):
    access = ok(ready, owner, 'owner.access', {'space': space})
    row = one(access, lambda item: item['identity'] == consumer['identity'])
    ok(ready, owner, 'owner.approve', {
        'space': space, 'identity': consumer['identity'],
        'reads': row['declared-reads'], 'writes': row['declared-writes'],
    })


def check(mode):
    actual = subprocess.check_output(['git', '-C', str(ATTITUDES), 'rev-parse', 'HEAD'], text=True).strip()
    assert actual == PIN, f'Attitudes runner must be pinned at {PIN}, got {actual}'
    options = ['--pick-providers'] if mode == 'per-mod' else []
    process = subprocess.Popen([str(RUNNER), '--identity', mode, *options, *map(str, FOLDERS)],
                               cwd=ATTITUDES, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    try:
        line = process.stdout.readline()
        assert line, process.stderr.read()
        ready = json.loads(line)
        mods = {mod['local']: mod for mod in ready['mods']}
        owner, delib = mods['attitudes'], mods['deliberation']
        identity = delib['identity']
        assert ok(ready, delib, 'api.identity', {}) == identity
        assert (identity.startswith('local/')) == (mode == 'local')
        if mode == 'per-mod':
            assert identity.split('/')[0] != owner['identity'].split('/')[0]
        space = f's651-{mode}'
        opening = {'space': space, 'subject': None,
                   'question': 'Should the block plant shade trees?', 'positions': []}
        first = call(ready, delib, 'api.open', opening)
        assert first.get('err') == 'not_granted', first
        approve(ready, owner, delib, space)
        question = ok(ready, delib, 'api.open', opening)
        assert ok(ready, delib, 'api.open', opening) == question
        row = one(ok(ready, delib, 'api.list', {'space': space}), lambda item: item['id'] == question)
        root = row['roots'][0]
        for role in ('judge-claim', 'judge-edge'):
            ok(ready, owner, 'owner.enable-role', {
                'space': space, 'identity': identity, 'name': role, 'enabled': True})
        ok(ready, delib, 'api.govern', {
            'space': space, 'question': question, 'budget': {'claims': 1, 'rounds': 1},
            'roles': [], 'judges': ['jev', 'caller:page'], 'muted': [],
        })
        ok(ready, delib, 'api.stance', {'space': space, 'node': root, 'per-mille': 700,
                                      'basis': 'opinion', 'mode': 'own'})
        claim = ok(ready, delib, 'api.raise-claim', {
            'space': space, 'question': question, 'text': 'Shade cools the street',
            'target': root, 'polarity': 'support', 'mode': 'own',
        })
        shared = {'space': space, 'question': question, 'lens': LENS}
        before = ok(ready, delib, 'api.map', shared)
        assert claim in {node['id'] for node in before['nodes']}, before
        detail_args = {'space': space, 'node': root, 'lens': LENS}
        for _ in range(80):
            detail = ok(ready, delib, 'api.inspect', detail_args)
            if any('judge:jev;' in entry['provenance'] for entry in detail['entries']):
                break
            time.sleep(0.25)
        assert any('judge:jev;' in entry['provenance'] for entry in detail['entries']), detail
        ok(ready, delib, 'api.impression', {
            'space': space, 'question': question, 'node': root,
            'per-mille': 900, 'model': 's651-published',
        })
        detail = ok(ready, delib, 'api.inspect', detail_args)
        jev = one(detail['entries'], lambda entry: 'judge:jev;' in entry['provenance'])
        outside = one(detail['entries'], lambda entry: 'judge:caller:page;' in entry['provenance'])
        assert jev['voice'] != outside['voice'], detail
        assert jev['voice'].startswith('agent:' + identity + '/')
        assert outside['voice'].startswith('agent:' + identity + '/')
        assert all(entry['kind'].startswith(identity + '#') for entry in detail['entries']), detail
        if mode != 'local':
            assert all(not entry['voice'].startswith('agent:local/deliberation') for entry in detail['entries']), detail
        stored = ok(ready, owner, 'api.current', {
            'space': space, 'kinds': [f'{identity}#deliberation.{kind}' for kind in ('raise', 'stance', 'impression')],
            'subjects': None,
        })
        assert stored and all(entry['kind'].startswith(identity + '#') for entry in stored), stored
        if mode != 'local':
            assert all(not entry['voice'].startswith('agent:local/deliberation') for entry in stored), stored
        full = ok(ready, delib, 'api.answer', {**shared, 'semantics': None})
        without = ok(ready, delib, 'api.answer', {
            **shared, 'lens': {**LENS, 'dropped': [outside['voice']]}, 'semantics': None})
        assert full != without, (full, without)
        before_reload = ok(ready, delib, 'api.map', shared)
        from playwright.sync_api import sync_playwright
        with sync_playwright() as playwright:
            browser_path = os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or shutil.which('google-chrome')
            browser = playwright.chromium.launch(executable_path=browser_path, args=[
                '--no-sandbox', '--host-resolver-rules=MAP *.localhost 127.0.0.1'])
            try:
                page = browser.new_page(viewport={'width': 375, 'height': 850})
                page.goto(delib['url'] + '?' + urlencode({'space': space, 'question': question}))
                page.locator('.live-map').wait_for()
                page.get_by_text('Shade cools the street').first.wait_for()
                assert page.locator('.map-node-card').count() >= 2
                page.reload()
                page.locator('.live-map').wait_for()
                page.get_by_text('Shade cools the street').first.wait_for()
                assert page.locator('.map-node-card').count() >= 2
                page.locator('.map-node-card').filter(has_text='Should the block plant shade trees?').get_by_role('button', name='Inspect').first.click()
                page.locator('.map-detail').get_by_text('judge (Jev) for you').wait_for()
                page.locator('.map-detail').get_by_text('judge (page) for you').wait_for()
            finally:
                browser.close()
        assert ok(ready, delib, 'api.map', shared) == before_reload
        draft = ok(ready, delib, 'api.stance', {
            'space': space, 'node': root, 'per-mille': 350,
            'basis': 'opinion', 'mode': 'draft',
        })
        drafts = ok(ready, owner, 'api.drafts', {'space': space})
        owned_draft = one(drafts, lambda entry: entry['id'] == draft)
        assert owned_draft['voice'] == f'agent:{identity}', owned_draft
        # A recorded preview is requested through C4; the page never hands out an unbound JSON file.
        demo_space = f'{space}-demo'
        first_demo = call(ready, delib, 'api.run-demo', {'space': demo_space})
        assert 'err' in first_demo, first_demo
        approve(ready, owner, delib, demo_space)
        for role in ('proposer-claim', 'demo-judge-claim'):
            ok(ready, owner, 'owner.enable-role', {
                'space': demo_space, 'identity': identity, 'name': role, 'enabled': True})
        demo_question = ok(ready, delib, 'api.run-demo', {'space': demo_space})
        demo_row = one(ok(ready, delib, 'api.list', {'space': demo_space}),
                       lambda item: item['id'] == demo_question)
        demo_detail = ok(ready, delib, 'api.inspect', {
            'space': demo_space, 'node': demo_row['roots'][0], 'lens': LENS})
        assert any('recorded' in entry['provenance'] for entry in demo_detail['entries']), demo_detail
        assert all(entry['kind'].startswith(identity + '#') for entry in demo_detail['entries']), demo_detail
        demo_current = ok(ready, owner, 'api.current', {
            'space': demo_space,
            'kinds': [f'{identity}#deliberation.raise', f'{identity}#deliberation.impression'],
            'subjects': None,
        })
        recorded = [entry for entry in demo_current if entry['prov']['source'] == 'recorded']
        assert {entry['kind'] for entry in recorded} == {
            f'{identity}#deliberation.raise', f'{identity}#deliberation.impression'}, recorded
        assert all(entry['voice'].startswith('agent:' + identity + '/') for entry in recorded), recorded
        print(f'{mode}: {identity}; stance, claim, two judges, answer exclusion, map reload, recorded demo passed', flush=True)
    finally:
        process.send_signal(signal.SIGTERM)
        process.communicate(timeout=10)
        assert process.returncode == 0, process.returncode


if __name__ == '__main__':
    for mode in ('local', 'shared', 'per-mod'):
        check(mode)
