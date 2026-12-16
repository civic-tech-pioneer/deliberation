"""F2.1: overlapping run-demo calls return typed results, never a host 409."""

import json
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from c4_contracts import deliberation_access, page, page_error
from preview import serve, stop


def call_run_demo(port, space, barrier):
    barrier.wait()
    request = urllib.request.Request(
        f'http://localhost:{port}/call',
        json.dumps({'fn': 'api.run-demo', 'args': {'space': space}}).encode(),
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


def main():
    started = False
    try:
        preview = serve()
        started = True
        port = preview['result']['api'].split(':')[2].split('/')[0]
        prefix = f'regress-s558-run-demo-{time.time_ns()}'
        live = [f'{prefix}-live-{index}' for index in range(6)]
        fresh = [f'{prefix}-fresh-{index}' for index in range(6)]
        for space in fresh + live:
            assert page_error(port, 'deliberation', 'api.open', {
                'space': space, 'subject': None, 'question': 'Grant probe', 'positions': [],
            }) == 'not_granted'
            access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': space}))
            page(port, 'attitudes', 'owner.approve', {
                'space': space, 'identity': access['identity'],
                'reads': access['declared-reads'], 'writes': access['declared-writes'],
            })
            if space == fresh[0]:
                # The first refusal declares the two replay roles for the owner.
                assert page_error(port, 'deliberation', 'api.run-demo', {'space': space}) == 'role_disabled'
            for role in ('proposer-claim', 'demo-judge-claim'):
                page(port, 'attitudes', 'owner.enable-role', {
                    'space': space, 'identity': access['identity'], 'name': role, 'enabled': True,
                })
            if space in live:
                question = page(port, 'deliberation', 'api.open', {
                    'space': space, 'subject': None, 'question': 'Should the street add a rain garden?',
                    'positions': [],
                })
                root = page(port, 'deliberation', 'api.list', {'space': space})[0]['roots'][0]
                page(port, 'deliberation', 'api.raise-claim', {
                    'space': space, 'question': question, 'text': 'Rain gardens absorb runoff',
                    'target': root, 'polarity': 'support', 'mode': 'own',
                })

        spaces = live + fresh
        barrier = Barrier(len(spaces))
        with ThreadPoolExecutor(max_workers=len(spaces)) as pool:
            results = list(pool.map(lambda space: call_run_demo(port, space, barrier), spaces))
        for space, (status, value) in zip(spaces, results):
            assert status == 200, (space, status, value)
            assert isinstance(value, dict) and ('ok' in value or 'err' in value), (space, value)
            if space in live:
                assert value.get('err') in ('live_attitudes_present', 'state_conflict'), (space, value)
            else:
                assert isinstance(value.get('ok'), str) or value.get('err') in ('state_conflict', 'role_disabled'), (space, value)
        print('regress_S558_run_demo_never_raw_409: passed')
    finally:
        if started:
            stop()


if __name__ == '__main__':
    main()
