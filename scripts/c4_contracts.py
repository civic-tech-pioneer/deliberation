"""C4 contract checks against live C1, C7, C8 and the page RPC in Watane."""
import json
import subprocess
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPACE = 's269-c4-contract'


def require_one(rows, predicate, description):
    matches = [row for row in rows if predicate(row)]
    assert len(matches) == 1, (description, matches, rows)
    return matches[0]


def deliberation_access(rows):
    return require_one(rows, lambda item: item['identity'] == 'local/deliberation', 'deliberation identity')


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
    provider_file = ROOT / '.watane-dev.json'
    prior_providers = provider_file.read_bytes() if provider_file.exists() else None
    foundation_file = ROOT.parent / 'attitudes/.watane-dev.json'
    prior_foundation = foundation_file.read_bytes() if foundation_file.exists() else None
    try:
        provider_file.write_text(json.dumps({'local_providers': {
            'attitudes': '../attitudes',
            'agent': '../agentic-harness/mock',
            'system-one': '../system-one/fake',
        }}))
        foundation_file.write_text(json.dumps({'local_providers': {
            'agent': '../agentic-harness/mock',
        }}))
        run = subprocess.run(['watane-dev', 'serve', '--json', '--dir', str(ROOT)], capture_output=True, text=True)
        assert run.returncode == 0, run.stdout + run.stderr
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
        row = deliberation_access(access)
        page(port, 'attitudes', 'owner.approve', {
            'space': SPACE, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes'],
        })
        first = page(port, 'deliberation', 'api.open', args)
        # S300: a refused kind must not poison declarations for any later space.
        refused = page_error(port, 'deliberation', 'api.open', {
            'space': SPACE, 'subject': 'local/other#thing:1', 'question': None, 'positions': [],
        })
        assert 'invalid_kind' in refused, refused
        later = page(port, 'deliberation', 'api.open', {
            'space': SPACE, 'subject': None, 'question': 'After the typo?', 'positions': [],
        })
        assert later, later
        page(port, 'deliberation', 'api.answer', {
            'space': SPACE, 'question': first,
            'lens': {'voices': 'both', 'basis': 'both', 'dropped': []}, 'semantics': None,
        })
        again = page(port, 'deliberation', 'api.open', args)
        # F-DEL-1: reopening the same question in a space returns its deliberation.
        assert first == again
        roles = page(port, 'attitudes', 'api.roles', {'space': SPACE})
        assert {'proposer-claim', 'proposer-edge', 'demo-judge-claim'} <= {role['name'] for role in roles}, roles
        records = page(port, 'deliberation', 'api.list', {'space': SPACE})
        assert len(records) == 2 and any(record['id'] == first for record in records)
        original = require_one(records, lambda record: record['id'] == first, 'original question')
        # F-DEL-3: opening without a supplied budget chooses the documented defaults.
        assert original['budget'] == {'claims': 60, 'rounds': 1}, original
        assert page_error(port, 'deliberation', 'api.govern', {
            'space': SPACE, 'question': first, 'budget': {'claims': 0, 'rounds': 1},
            'roles': None, 'judges': None, 'muted': None,
        }) == 'invalid_budget'
        roots = original['roots']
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
        assert page_error(port, 'deliberation', 'api.demo-item', {
            'space': SPACE, 'node': first,
        }) == 'demo_item_requires_claim'
        assert [x['per-mille'] for x in initial] == [500, 500], initial
        second = page(port, 'deliberation', 'api.open', {**args, 'question': 'Should the library open on Sundays?'})
        assert second != first
        assert page(port, 'deliberation', 'api.open', {**args, 'question': 'Should the library open on Sundays?'}) == second
        second_roots = require_one(page(port, 'deliberation', 'api.list', {'space': SPACE}), lambda x: x['id'] == second, 'second question')['roots']
        # F-DEL-2: positions are rooted separately for each question.
        assert not set(roots) & set(second_roots), (roots, second_roots)
        second_shared = {'space': SPACE, 'question': second, 'lens': lens}
        second_map = page(port, 'deliberation', 'api.map', second_shared)
        assert not set(roots) & {x['id'] for x in second_map['nodes']}, second_map
        assert [x['per-mille'] for x in page(port, 'deliberation', 'api.answer', {**second_shared, 'semantics': None})] == [500, 500]
        claim = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': first, 'text': 'Trees lower summer heat',
            'target': roots[0], 'polarity': 'support', 'mode': 'own',
        })
        shared_claim = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': second, 'text': 'Trees lower summer heat',
            'target': second_roots[0], 'polarity': 'support', 'mode': 'own',
        })
        assert claim == shared_claim
        second_raised = page(port, 'deliberation', 'api.answer', {**second_shared, 'semantics': None})
        assert {x['root']: x['per-mille'] for x in second_raised} == {
            second_roots[0]: 625, second_roots[1]: 500,
        }, second_raised
        mapped = page(port, 'deliberation', 'api.map', shared)
        assert len(mapped['nodes']) == 4, mapped
        edge = require_one(mapped['nodes'], lambda x: x['kind'] == 'edge', 'raised edge')
        assert edge['source'] == claim and edge['target'] == roots[0] and edge['polarity'] == 'support'
        for node in (claim, edge['id']):
            node_detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': node, 'lens': lens})
            assert any(entry['kind'] == 'local/deliberation#deliberation.raise' and 'caller:page;' in entry['provenance']
                       for entry in node_detail['entries']), node_detail
            # F-STN-2: raising a claim or edge does not write a stance at any value.
            assert not any(entry['kind'].endswith('deliberation.stance')
                           for entry in node_detail['entries']), node_detail
        # One 0.5 source and a 0.5 edge give energy 0.25: DF-QuAD 0.5 + 0.5*0.25 = 0.625.
        raised = page(port, 'deliberation', 'api.answer', {**shared, 'semantics': 'dfquad-1'})
        # F-STN-2: the raised source and edge have no stances; their base stays 0.5.
        assert {x['root']: x['per-mille'] for x in raised} == {
            roots[0]: 625, roots[1]: 500,
        }, raised
        # F-SHW-D4: every node of the map has a sway; a support claim moves the answer up.
        sways = page(port, 'deliberation', 'api.sways', shared)
        assert len(sways) == 4 and [x['node'] for x in sways] == sorted(x['node'] for x in sways), sways
        assert page_error(port, 'deliberation', 'api.sways', {**shared, 'question': 'nope'}) == page_error(
            port, 'deliberation', 'api.cruxes', {**shared, 'question': 'nope'})
        claim_sway = require_one(sways, lambda x: x['node'] == claim, 'support claim sway')
        assert claim_sway['if-true'] > claim_sway['if-false'] and claim_sway['voi'] >= 0, claim_sway
        draft = page(port, 'deliberation', 'api.stance', {
            'space': SPACE, 'node': roots[0], 'per-mille': 800, 'basis': 'opinion', 'mode': 'draft',
        })
        before = page(port, 'deliberation', 'api.answer', {**shared, 'semantics': None})
        # F-USE-2: a caller draft has no effect until the participant confirms it.
        assert before == raised, (before, raised)
        page(port, 'attitudes', 'owner.confirm', {'space': SPACE, 'decisions': [
            {'id': draft, 'action': 'confirm', 'value': None},
        ]})
        after = page(port, 'deliberation', 'api.answer', {**shared, 'semantics': None})
        assert {x['root']: x['per-mille'] for x in after} == {
            roots[0]: 850, roots[1]: 500,
        }, after
        separate = page(port, 'deliberation', 'api.answer', {**second_shared, 'semantics': None})
        assert {x['root']: x['per-mille'] for x in separate} == {
            second_roots[0]: 625, second_roots[1]: 500,
        }, separate
        person = page(port, 'deliberation', 'api.answer', {
            **shared, 'lens': {'voices': 'people', 'basis': 'both', 'dropped': []}, 'semantics': None,
        })
        assert person == after, person
        # S309: the capability seeds and replays its own cassette before live writes.
        demo_space = 'demo'
        demo_row = page(port, 'attitudes', 'owner.access', {'space': demo_space})
        page(port, 'attitudes', 'owner.approve', {
            'space': demo_space, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes'],
        })
        assert page_error(port, 'deliberation', 'api.run-demo', {'space': demo_space}) == 'role_disabled'
        page(port, 'attitudes', 'owner.enable-role', {
            'space': demo_space, 'identity': 'local/deliberation', 'name': 'proposer-claim', 'enabled': True,
        })
        assert page_error(port, 'deliberation', 'api.run-demo', {'space': demo_space}) == 'role_disabled'
        def recorded_proposals():
            rows = page(port, 'attitudes', 'api.history', {
                'space': demo_space, 'kinds': ['local/deliberation#deliberation.raise'], 'subjects': None,
            })
            return [entry for entry in rows if entry['attitude']['prov']['source'] == 'recorded'
                    and '/proposer-claim/' in entry['attitude']['voice']]
        assert len(recorded_proposals()) == 1, recorded_proposals()
        page(port, 'attitudes', 'owner.enable-role', {
            'space': demo_space, 'identity': 'local/deliberation', 'name': 'demo-judge-claim', 'enabled': True,
        })
        demo_question = page(port, 'deliberation', 'api.run-demo', {'space': demo_space})
        assert page(port, 'deliberation', 'api.run-demo', {'space': demo_space}) == demo_question
        demo_record = require_one(page(port, 'deliberation', 'api.list', {'space': demo_space}), lambda x: x['id'] == demo_question, 'demo question')
        demo_root = demo_record['roots'][0]
        demo_shared = {'space': demo_space, 'question': demo_question, 'lens': lens}
        for _ in range(10):
            demo_map = page(port, 'deliberation', 'api.map', demo_shared)
            if any(x['kind'] == 'edge' for x in demo_map['nodes']):
                break
            time.sleep(1)
        assert any(x['kind'] == 'edge' for x in demo_map['nodes']), demo_map
        proposal = json.loads((ROOT / 'ui-src/public/demo/cassette.json').read_text())['answer']
        proposal_text = json.loads(bytes(proposal).decode())['text'] if isinstance(proposal, list) else proposal['text']
        assert any(node['kind'] == 'claim' and node['text'] == proposal_text
                   for node in demo_map['nodes']), demo_map
        raises = page(port, 'attitudes', 'api.current', {
            'space': demo_space, 'kinds': ['local/deliberation#deliberation.raise'], 'subjects': None,
        })
        recorded_raise = require_one(raises, lambda entry: entry['prov']['source'] == 'recorded' and '/proposer-claim/' in entry['voice'], 'recorded proposal')
        assert len(recorded_proposals()) == 1, recorded_proposals()
        for operation, prefix in (('raise-claim', 'claim'), ('raise-edge', 'edge')):
            assert any(entry['subject'].startswith(f'local/deliberation#deliberation.{prefix}:')
                       and entry['prov']['source'].startswith('caller:page;')
                       and f'operation:{operation};role-result:{recorded_raise["id"]}' in entry['prov']['source']
                       for entry in raises), raises
        detail = page(port, 'deliberation', 'api.inspect', {'space': demo_space, 'node': demo_root, 'lens': lens})
        assert any('recorded' in entry['provenance'] and entry['basis'] == 'assessment' for entry in detail['entries']), detail
        demo_answer = page(port, 'deliberation', 'api.answer', {**demo_shared, 'semantics': None})
        assert demo_answer[0]['per-mille'] > 500, demo_answer
        draft = page(port, 'deliberation', 'api.stance', {
            'space': demo_space, 'node': demo_root, 'per-mille': 200, 'basis': 'opinion', 'mode': 'draft',
        })
        page(port, 'attitudes', 'owner.confirm', {'space': demo_space, 'decisions': [
            {'id': draft, 'action': 'confirm', 'value': None},
        ]})
        moved = page(port, 'deliberation', 'api.answer', {**demo_shared, 'semantics': None})
        assert moved[0]['per-mille'] != demo_answer[0]['per-mille'], (demo_answer, moved)
        # Roles are declared during open, so the owner can enable a scripted
        # proposer before its first round; the real C1/C5 path must raise an edge.
        role_space = 's269-first-proposer'
        role_args = {'space': role_space, 'subject': None,
                     'question': 'Should the pool stay open?', 'positions': []}
        page_error(port, 'deliberation', 'api.open', role_args)
        role_access = require_one(page(port, 'attitudes', 'owner.access', {'space': role_space}), lambda x: x['identity'] == row['identity'], 'role access')
        page(port, 'attitudes', 'owner.approve', {
            'space': role_space, 'identity': row['identity'],
            'reads': role_access['declared-reads'], 'writes': role_access['declared-writes'],
        })
        role_question = page(port, 'deliberation', 'api.open', role_args)
        role_record = require_one(page(port, 'deliberation', 'api.list', {'space': role_space}), lambda x: x['id'] == role_question, 'role question')
        role_item = page(port, 'deliberation', 'api.demo-item', {
            'space': role_space, 'node': role_record['roots'][0],
        })
        ask = json.dumps({'type': 'local/deliberation#deliberation.claim',
                          'title': role_args['question'], 'body': '', 'refs': []},
                         sort_keys=True, separators=(',', ':'))
        subject = json.dumps([{'type': 'text', 'text': ask}], sort_keys=True, separators=(',', ':'))
        response = json.dumps([{'type': 'text', 'text': json.dumps(list(
            b'{"text":"Evening swimmers need access","polarity":"support"}'))}],
            separators=(',', ':'))
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': subject, 'answer': response, 'failed': False,
        })
        page(port, 'attitudes', 'owner.enable-role', {
            'space': role_space, 'identity': row['identity'],
            'name': 'proposer-claim', 'enabled': True,
        })
        role_shared = {'space': role_space, 'question': role_question, 'lens': lens}
        for _ in range(10):
            role_map = page(port, 'deliberation', 'api.map', role_shared)
            if any(x['kind'] == 'edge' for x in role_map['nodes']):
                break
            time.sleep(1)
        assert any(x['kind'] == 'edge' for x in role_map['nodes']), role_map
        # F-EXP-6, F-EXP-7, F-SHW-D5: one round by default, then budget says why it stopped.
        for _ in range(10):
            plan = page(port, 'deliberation', 'api.exploration', {'space': role_space, 'question': role_question})
            if plan['stopped'] == 'budget':
                break
            time.sleep(1)
        assert plan['stopped'] == 'budget' and plan['rounds-used'] == 1 and plan['now'] is None, plan
        assert plan['threshold'] == 0.01 and plan['budget'] == {'claims': 60, 'rounds': 1}, plan
        assert plan['claims-used'] == 1 and plan['next'] is None, plan
        proposed = require_one(role_map['nodes'], lambda x: x['kind'] == 'claim' and x['text'] == 'Evening swimmers need access', 'proposed claim')
        assert {x['node'] for x in plan['queue']} == {x['id'] for x in role_map['nodes']}, plan
        # F-DEL-3: the creator steers a node; refusals are named.
        role_node = {'space': role_space, 'question': role_question}
        assert page_error(port, 'deliberation', 'api.steer', {**role_node, 'node': 'nope', 'mode': 'expand'}) == 'unknown_node'
        assert page_error(port, 'deliberation', 'api.steer', {**role_node, 'question': 'nope', 'node': proposed['id'], 'mode': 'expand'}) == 'unknown_question'
        second_ask = json.dumps({'type': 'local/deliberation#deliberation.claim',
                                 'title': 'Evening swimmers need access', 'body': '', 'refs': []},
                                sort_keys=True, separators=(',', ':'))
        second_subject = json.dumps([{'type': 'text', 'text': second_ask}], sort_keys=True, separators=(',', ':'))
        second_response = json.dumps([{'type': 'text', 'text': json.dumps(list(
            b'{"text":"Lane hours can be shared","polarity":"support"}'))}],
            separators=(',', ':'))
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': second_subject, 'answer': second_response, 'failed': False,
        })
        page(port, 'deliberation', 'api.govern', {**role_node, 'budget': {'claims': 60, 'rounds': 2},
                                                 'roles': None, 'judges': None, 'muted': None})
        page(port, 'deliberation', 'api.steer', {**role_node, 'node': proposed['id'], 'mode': 'expand'})
        for _ in range(15):
            second_map = page(port, 'deliberation', 'api.map', role_shared)
            if any(x['kind'] == 'edge' and x['target'] == proposed['id'] for x in second_map['nodes']):
                break
            time.sleep(1)
        assert any(x['kind'] == 'edge' and x['target'] == proposed['id'] for x in second_map['nodes']), second_map
        for _ in range(10):
            plan = page(port, 'deliberation', 'api.exploration', role_node)
            if plan['stopped'] == 'budget':
                break
            time.sleep(1)
        assert plan['stopped'] == 'budget' and plan['rounds-used'] == 2 and plan['claims-used'] == 2, plan
        used = require_one(plan['queue'], lambda x: x['node'] == proposed['id'], 'proposed claim in queue')
        assert used['rounds'] == 1 and used['steer'] == 'auto', used
        # F-EXP-7: the creator ending the question is the reason, ahead of the budget.
        page(port, 'deliberation', 'api.stop', role_node)
        assert page(port, 'deliberation', 'api.exploration', role_node)['stopped'] == 'creator'
        page(port, 'deliberation', 'api.archive', role_node)
        assert page_error(port, 'deliberation', 'api.steer', {**role_node, 'node': proposed['id'], 'mode': 'stop'}) == 'question_archived'
        print('C4 live contracts: idempotent open, DF-QuAD, confirmed draft, recorded proposer and judge demo passed')
    finally:
        if started:
            subprocess.run(['watane-dev', 'serve', '--stop', '--dir', str(ROOT)], check=True, stdout=subprocess.DEVNULL)
        if prior_providers is None:
            provider_file.unlink(missing_ok=True)
        else:
            provider_file.write_bytes(prior_providers)
        if prior_foundation is None:
            foundation_file.unlink(missing_ok=True)
        else:
            foundation_file.write_bytes(prior_foundation)


if __name__ == '__main__':
    main()
