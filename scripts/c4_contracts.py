"""C4 contract checks against live C1, C7, C8 and the page RPC in Watane."""
import json
import subprocess
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPACE = 's269-c4-contract'


def page(port, host, name, args):
    url = f'http://localhost:{port}/call'
    request = urllib.request.Request(url, json.dumps({'fn': name, 'args': args}).encode(), headers={
        'Host': f'{host}.localhost:{port}',
        'Origin': f'http://{host}.localhost:{port}',
        'Content-Type': 'application/json',
    })
    result = json.load(urllib.request.urlopen(request))['value']
    assert 'ok' in result, (name, result)
    return result['ok']


def page_error(port, host, name, args):
    url = f'http://localhost:{port}/call'
    request = urllib.request.Request(url, json.dumps({'fn': name, 'args': args}).encode(), headers={
        'Host': f'{host}.localhost:{port}',
        'Origin': f'http://{host}.localhost:{port}',
        'Content-Type': 'application/json',
    })
    result = json.load(urllib.request.urlopen(request))['value']
    assert 'err' in result, (name, result)
    return result['err']


def main():
    started = False
    try:
        run = subprocess.run(['watane-dev', 'serve', '--json', '--dir', str(ROOT)], capture_output=True, text=True, check=True)
        preview = json.loads(run.stdout.splitlines()[-1])
        assert preview['ok'], preview
        started = True
        port = preview['result']['api'].split(':')[2].split('/')[0]
        question = 'Should the city plant more street trees?'
        args = {'space': SPACE, 'subject': None, 'question': question, 'positions': ['Yes', 'No']}
        try:
            page(port, 'deliberation', 'api.open', args)
        except AssertionError as error:
            assert 'not_granted' in str(error), error
        access = page(port, 'attitudes', 'owner.access', {'space': SPACE})
        row = next(item for item in access if item['identity'].endswith('/deliberation'))
        page(port, 'attitudes', 'owner.approve', {
            'space': SPACE, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes'],
        })
        first = page(port, 'deliberation', 'api.open', args)
        again = page(port, 'deliberation', 'api.open', args)
        assert first == again
        roles = page(port, 'attitudes', 'api.roles', {'space': SPACE})
        assert {'proposer-claim', 'proposer-edge', 'demo-judge-claim'} <= {role['name'] for role in roles}, roles
        records = page(port, 'deliberation', 'api.list', {'space': SPACE})
        assert len(records) == 1 and records[0]['id'] == first
        roots = records[0]['roots']
        replay_item = page(port, 'deliberation', 'api.demo-item', {'space': SPACE, 'node': roots[0]})
        assert replay_item.startswith('local/deliberation#deliberation.claim:'), replay_item
        lens = {'voices': 'both', 'basis': 'both', 'dropped': []}
        shared = {'space': SPACE, 'question': first, 'lens': lens}
        initial = page(port, 'deliberation', 'api.answer', {**shared, 'semantics': None})
        assert page_error(port, 'deliberation', 'api.answer', {**shared, 'semantics': 'wlo'}) == 'unsupported_semantics'
        assert page_error(port, 'deliberation', 'api.govern', {
            'space': SPACE, 'question': first, 'budget': None,
            'roles': ['sorter'], 'judges': None, 'muted': None,
        }) == 'unsupported_role:sorter'
        assert page_error(port, 'deliberation', 'api.pause', {
            'space': SPACE, 'question': 'missing',
        }) == 'unknown_question'
        assert [x['per-mille'] for x in initial] == [500, 500], initial
        claim = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': first, 'text': 'Trees lower summer heat',
            'target': roots[0], 'polarity': 'support', 'mode': 'own',
        })
        mapped = page(port, 'deliberation', 'api.map', shared)
        assert len(mapped['nodes']) == 4, mapped
        edge = next(x for x in mapped['nodes'] if x['kind'] == 'edge')
        assert edge['source'] == claim and edge['target'] == roots[0] and edge['polarity'] == 'support'
        # One 0.5 source and a 0.5 edge give energy 0.25: DF-QuAD 0.5 + 0.5*0.25 = 0.625.
        raised = page(port, 'deliberation', 'api.answer', {**shared, 'semantics': 'dfquad-1'})
        assert [x['per-mille'] for x in raised] == [625, 500], raised
        draft = page(port, 'deliberation', 'api.stance', {
            'space': SPACE, 'node': roots[0], 'per-mille': 800, 'basis': 'opinion', 'mode': 'draft',
        })
        before = page(port, 'deliberation', 'api.answer', {**shared, 'semantics': None})
        assert before == raised, (before, raised)
        page(port, 'attitudes', 'owner.confirm', {'space': SPACE, 'decisions': [
            {'id': draft, 'action': 'confirm', 'value': None},
        ]})
        after = page(port, 'deliberation', 'api.answer', {**shared, 'semantics': None})
        assert [x['per-mille'] for x in after] == [850, 500], after
        person = page(port, 'deliberation', 'api.answer', {
            **shared, 'lens': {'voices': 'people', 'basis': 'both', 'dropped': []}, 'semantics': None,
        })
        assert person == after, person
        print('C4 live contracts: idempotent open, approval, DF-QuAD golden map, confirmed draft passed')
    finally:
        if started:
            subprocess.run(['watane-dev', 'serve', '--stop', '--dir', str(ROOT)], check=True, stdout=subprocess.DEVNULL)


if __name__ == '__main__':
    main()
