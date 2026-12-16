"""#192: overlapping opens return a typed result, never a raw host conflict."""

import json
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from c4_contracts import deliberation_access, page, page_error
from preview import serve, stop


def call_open(port, space, readings, barrier):
    barrier.wait()
    name = 'api.open-readings' if readings else 'api.open'
    args = {'space': space, 'subject': None, 'question': 'Should the street plant trees?'}
    args['readings' if readings else 'positions'] = ['Shade matters'] if readings else []
    request = urllib.request.Request(
        f'http://localhost:{port}/call',
        json.dumps({'fn': name, 'args': args}).encode(),
        headers={
            'Host': f'deliberation.localhost:{port}',
            'Origin': f'http://deliberation.localhost:{port}',
            'Content-Type': 'application/json',
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, json.load(response)['value']
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


def accepted_host_trap(status, value):
    """R1.a: the host's known overlapping-call trap is not a raw mod conflict."""
    if status != 422 or not isinstance(value, str):
        return False
    try:
        body = json.loads(value)
    except ValueError:
        return False
    return body == {'error': {'code': 'trap', 'message': 'the mod instance ended before its call returned'}}


def main():
    started = False
    try:
        preview = serve()
        started = True
        port = preview['result']['api'].split(':')[2].split('/')[0]
        ungranted = [f'regress-s563-ungranted-{time.time_ns()}-{i}' for i in range(12)]
        barrier = Barrier(len(ungranted))
        with ThreadPoolExecutor(max_workers=len(ungranted)) as pool:
            first = list(pool.map(lambda row: call_open(port, row[1], row[0] % 2 == 0, barrier), enumerate(ungranted)))
        traps = 0
        for space, (status, value) in zip(ungranted, first):
            if accepted_host_trap(status, value):
                traps += 1
                continue
            assert status == 200 and isinstance(value, dict) and value.get('err') in ('not_granted', 'state_conflict'), (space, status, value)
        assert traps < len(first), 'no typed ungranted open result was observed'
        spaces = [f'regress-s563-open-{time.time_ns()}-{i}' for i in range(12)]
        for space in spaces:
            assert page_error(port, 'deliberation', 'api.open', {
                'space': space, 'subject': None, 'question': 'Grant probe', 'positions': [],
            }) == 'not_granted'
            access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': space}))
            page(port, 'attitudes', 'owner.approve', {
                'space': space, 'identity': access['identity'],
                'reads': access['declared-reads'], 'writes': access['declared-writes'],
            })
        barrier = Barrier(len(spaces))
        with ThreadPoolExecutor(max_workers=len(spaces)) as pool:
            results = list(pool.map(lambda row: call_open(port, row[1], row[0] % 2 == 0, barrier), enumerate(spaces)))
        for space, (status, value) in zip(spaces, results):
            if accepted_host_trap(status, value):
                traps += 1
                continue
            assert status == 200, (space, status, value)
            assert isinstance(value, dict) and ('ok' in value or 'err' in value), (space, value)
            assert isinstance(value.get('ok', value.get('err')), str), (space, value)
        assert any(status == 200 for status, _ in results), 'no typed granted open result was observed'
        print(f'regress_S563_open_never_raw_409: passed ({traps} accepted host traps)')
    finally:
        if started:
            stop()


if __name__ == '__main__':
    main()
