"""Measure warm confirmation latency across 30 spaces (TECHNICAL 4, F-ROL-3).

Run from the repository root with ``python3 scripts/confirm_perf_probe.py``.
``preview.serve()`` reuses a running preview and removes ``ui-src/node_modules``.
The probe creates 32 spaces. Stopping the preview also deletes its data;
do not run it with a preview you need to keep.
"""
import subprocess
import time

from c4_contracts import answer, deliberation_access, page, page_error, proposer_round
from preview import serve, stop


def opened(space):
    question = f'Should the library open late in {space}?'
    args = {'space': space, 'subject': None, 'question': question, 'positions': []}
    assert page_error(port, 'deliberation', 'api.open', args) == 'not_granted'
    access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': space}))
    page(port, 'attitudes', 'owner.approve', {
        'space': space, 'identity': access['identity'], 'reads': access['declared-reads'],
        'writes': access['declared-writes'],
    })
    return question, page(port, 'deliberation', 'api.open', args), access


def trial(space):
    question, qid, access = opened(space)
    node = {'space': space, 'question': qid}
    page(port, 'agent', 'script.install', {
        'profile': 'proposer', 'subject': proposer_round(question, question),
        'answer': answer({'text': 'Late hours help shift workers', 'polarity': 'support'}),
        'failed': False,
    })
    page(port, 'attitudes', 'owner.enable-role', {
        'space': space, 'identity': access['identity'], 'name': 'proposer-round', 'enabled': True,
    })
    page(port, 'deliberation', 'api.govern', {
        **node, 'budget': {'claims': 4, 'rounds': 1}, 'roles': ['proposer'],
        'judges': [], 'muted': [],
    })
    deadline = time.monotonic() + 40
    while time.monotonic() < deadline:
        progress = page(port, 'deliberation', 'api.round-progress', node)
        if progress and progress['drafts']:
            break
        time.sleep(0.25)
    else:
        raise RuntimeError(f'no draft: {progress}')
    start = time.perf_counter()
    made = page(port, 'deliberation', 'api.confirm-round-draft', {
        **node, 'draft': progress['drafts'][0]['id'],
    })
    print(space, 'confirm_ms', round((time.perf_counter() - start) * 1000), 'made', made, flush=True)


def main():
    global port
    started = False
    try:
        preview = serve()
        started = True
        port = preview['result']['api'].split(':')[2].split('/')[0]
        prefix = f'confirm-perf-{time.time_ns()}'
        trial(prefix + '-initial')
        for i in range(30):
            space = f'{prefix}-fill-{i}'
            _, qid, _ = opened(space)
            page(port, 'deliberation', 'api.pause', {'space': space, 'question': qid})
            if i in (9, 19, 29):
                print('filled', i + 1, flush=True)
        trial(prefix + '-after30')
    except BaseException:
        if started:
            try:
                stop()
            except subprocess.CalledProcessError:
                pass  # Keep the original probe failure.
        raise
    else:
        if started:
            stop()


if __name__ == '__main__':
    main()
