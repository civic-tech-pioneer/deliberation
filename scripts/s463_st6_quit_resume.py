"""ST6 rehearsal for S463 (F-DEL-7, F-ROL-3, F-PAG-7): quit the watane app mid-round and reopen it.

Runs the released watane host binary of the preview on the scripted C5 and C8 providers (the sibling
checkouts, as `scripts/preview.py`). It is not the installed real-provider demo: that needs the
participant's Jev key and agent subscription. A question round is opened and governed from the page;
the proposer's role turn is held open; the app is killed (no page stays open) and started again on
the same home. The round must resume, not judge the root again, keep the resumed answer as a draft
until the creator confirms it, and report how it ended.
"""

import json
import os
import signal
import subprocess
import time
import urllib.request
from pathlib import Path

from c4_contracts import answer, proposer_round
from preview import serve, stop


def call(port, host, name, args, timeout=30):
    request = urllib.request.Request(
        f'http://localhost:{port}/call',
        json.dumps({'fn': name, 'args': args}).encode(),
        headers={'Host': f'{host}.localhost:{port}', 'Origin': f'http://{host}.localhost:{port}',
                 'Content-Type': 'application/json'},
    )
    return json.load(urllib.request.urlopen(request, timeout=timeout))['value']


def ok(port, host, name, args):
    value = call(port, host, name, args)
    assert 'ok' in value, (name, value)
    return value['ok']


def wait(what, check, seconds=60):
    deadline = time.time() + seconds
    while time.time() < deadline:
        value = check()
        if value:
            return value
        time.sleep(0.5)
    raise AssertionError(f'timed out: {what}')


def app(preview):
    """The preview's watane process: its pid, command line and home."""
    del preview
    cache = Path(os.environ.get('WATANE_DEV_CACHE', Path.home() / '.cache/watane-dev'))
    ready = next(cache.glob('previews/deliberation-*/ready.json'))
    home = Path(json.loads(ready.read_text())['home'])
    pid = json.loads((home / 'run.json').read_text())['pid']
    argv = Path(f'/proc/{pid}/cmdline').read_bytes().rstrip(b'\0').split(b'\0')
    return pid, [part.decode() for part in argv], home


def jev_entries(port, space, node):
    detail = ok(port, 'deliberation', 'api.inspect', {
        'space': space, 'node': node, 'lens': {'voices': 'both', 'basis': 'both', 'dropped': []}})
    return [e for e in detail['entries'] if 'judge:jev;request:' in e['provenance']]


def main():
    preview = serve()
    restarted = None
    try:
        port = next(page['url'].split(':')[-1].split('/')[0]
                    for page in preview['result']['pages'] if page['local'] == 'deliberation')
        space = f's463-st6-{time.time_ns()}'
        question = f'Should the library open late on {space}?'
        args = {'space': space, 'subject': None, 'question': question, 'positions': []}
        assert call(port, 'deliberation', 'api.open', args) == {'err': 'not_granted'}
        grant = next(row for row in ok(port, 'attitudes', 'owner.access', {'space': space})
                     if row['identity'] == 'local/deliberation')
        ok(port, 'attitudes', 'owner.approve', {'space': space, 'identity': grant['identity'],
                                                 'reads': grant['declared-reads'],
                                                 'writes': grant['declared-writes']})
        subject = proposer_round(question, question)
        ok(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': subject, 'failed': False,
            'answer': answer({'text': 'Late hours suit shift workers', 'polarity': 'support'})})
        ok(port, 'agent', 'script.hold', {'profile': 'proposer', 'subject': subject})
        qid = ok(port, 'deliberation', 'api.open', args)
        node = {'space': space, 'question': qid}
        ok(port, 'deliberation', 'api.govern', {**node, 'budget': {'claims': 4, 'rounds': 1},
                                                'roles': [], 'judges': ['jev'], 'muted': []})
        root = next(row for row in ok(port, 'deliberation', 'api.list', {'space': space})
                    if row['id'] == qid)['roots'][0]
        # A finished step before the quit: Jev's judgment of the root.
        judged = wait('Jev judges the root', lambda: jev_entries(port, space, root))
        # Then the proposer's turn, held open by the scripted provider until after the reopen.
        ok(port, 'deliberation', 'api.govern', {**node, 'budget': None, 'roles': ['proposer'],
                                                'judges': None, 'muted': None})
        progress = wait('the round is running', lambda: (
            p := ok(port, 'deliberation', 'api.round-progress', node))['state'] == 'running' and p, 30)
        time.sleep(3)
        progress = ok(port, 'deliberation', 'api.round-progress', node)
        assert progress['state'] == 'running' and not progress['drafts'], progress
        print('before quit:', progress['state'], [s['name'] for s in progress['steps']])

        # Quit the app mid-round, with the proposer's turn still open: nothing keeps a page open.
        pid, argv, home = app(preview)
        os.kill(pid, signal.SIGKILL)
        wait('the app exits', lambda: not Path(f'/proc/{pid}').exists() or
             b'zombie' in Path(f'/proc/{pid}/status').read_bytes().lower(), 20)
        time.sleep(2)
        log = open(home.parent / 'reopen.log', 'wb')
        restarted = subprocess.Popen(argv, cwd=Path(__file__).resolve().parents[1],
                                     stdout=log, stderr=subprocess.STDOUT, start_new_session=True)

        def reopened():
            assert restarted.poll() is None, (home.parent / 'reopen.log').read_text()
            try:
                run = json.loads((home / 'run.json').read_text())
            except (OSError, ValueError):
                return None
            return run['port'] if run['pid'] == restarted.pid else None
        port = wait('the app is back', reopened, 60)
        wait('the app answers', lambda: _answers(port), 60)
        ok(port, 'agent', 'script.release', {'profile': 'proposer', 'subject': subject})

        # F-DEL-7: the round goes on from its last finished step; F-ROL-3: its answer waits.
        progress = wait('the resumed round holds a draft',
                        lambda: (p := ok(port, 'deliberation', 'api.round-progress', node))['drafts'] and p, 90)
        assert [d['text'] for d in progress['drafts']] == ['Late hours suit shift workers'], progress
        texts = [n['text'] for n in ok(port, 'deliberation', 'api.map', {
            **node, 'lens': {'voices': 'both', 'basis': 'both', 'dropped': []}})['nodes']]
        assert 'Late hours suit shift workers' not in texts, texts
        # F-JDG-5: the root's finished judgment is not asked or written again after the restart.
        assert jev_entries(port, space, root) == judged, (judged, jev_entries(port, space, root))
        draft = progress['drafts'][0]['id']
        ok(port, 'deliberation', 'api.confirm-round-draft', {**node, 'draft': draft})
        texts = [n['text'] for n in ok(port, 'deliberation', 'api.map', {
            **node, 'lens': {'voices': 'both', 'basis': 'both', 'dropped': []}})['nodes']]
        assert 'Late hours suit shift workers' in texts, texts
        # F-PAG-7: a page opened now learns how the round ended.
        ended = wait('the round ends', lambda: (p := ok(port, 'deliberation', 'api.round-progress', node))
                     ['state'] in ('done', 'failed') and p, 90)
        print('after reopen:', ended['state'], ended['outcome'], [s['failure'] for s in ended['steps']])
        print('S463 ST6 rehearsal (quit and reopen on scripted providers): passed')
    finally:
        if restarted is not None:
            restarted.kill()
        stop()


def _answers(port):
    try:
        urllib.request.urlopen(f'http://localhost:{port}/', timeout=2)
        return True
    except OSError as error:
        return getattr(error, 'code', None) is not None


if __name__ == '__main__':
    main()
