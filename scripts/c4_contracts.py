"""C4 contract checks against live C1, C7, C8 and the page RPC in Watane."""
import hashlib
import json
import re
import time
import urllib.request
from pathlib import Path

from preview import serve, stop

ROOT = Path(__file__).resolve().parents[1]
SPACE = 's269-c4-contract'


def rust_const(name):
    """A string constant of logic/src/round.rs, so the scripted subjects match byte for byte."""
    source = (ROOT / 'logic/src/round.rs').read_text()
    match = re.search(r'const ' + name + r': &str = "((?:[^"\\]|\\.)*)";', source)
    assert match, name
    return match.group(1).replace('\\"', '"').replace('\\\\', '\\')


def compact(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False)


def round_subject(title, body):
    """The exact C5 role-turn prompt for one round item: its body (TECHNICAL 4, Async round).

    The title stays on the C1 round item; the tool-less prompt is the body alone.
    """
    del title
    return compact(body)


def proposer_round(question, text, earlier=(), rejected=(), by='proposer', n=1):
    return round_subject(f'{by} round {n}', {
        'role': 'proposer', 'question': question, 'target': {'kind': 'claim', 'text': text},
        'ask': rust_const('CLAIM_ASK'), 'earlier': list(earlier), 'rejected': list(rejected),
    })


def answer(value):
    """A scripted C5 answer: one text block holding the role's JSON answer."""
    return json.dumps([{'type': 'text', 'text': compact(value)}], separators=(',', ':'))


def confirm_drafts(port, node, timeout=20):
    """F-ROL-3: a round's role answers wait as drafts until the creator confirms them."""
    for _ in range(timeout * 4):
        progress = page(port, 'deliberation', 'api.round-progress', node)
        if progress and progress['drafts']:
            break
        time.sleep(0.25)
    assert progress and progress['drafts'], progress
    return [page(port, 'deliberation', 'api.confirm-round-draft', {**node, 'draft': draft['id']})
            for draft in progress['drafts']]


def extractor_subject(speaker, body):
    return compact([{'type': 'text', 'text': compact({
        'role': 'extractor', 'version': 1,
        'turns': [{'turn': 1, 'speaker': speaker, 'text': body}],
        'format': {'items': [{'turn': 1, 'claim': 'claim text',
                              'because': 'optional supporting reason', 'stance': 0}]},
    })}])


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
    result = json.load(urllib.request.urlopen(request, timeout=30))['value']
    assert 'ok' in result, (name, result)
    return result['ok']


def page_error(port, host, name, args):
    url = f'http://localhost:{port}/call'
    request = urllib.request.Request(url, json.dumps({'fn': name, 'args': args}).encode(), headers={
        'Host': f'{host}.localhost:{port}',
        'Origin': f'http://{host}.localhost:{port}',
        'Content-Type': 'application/json',
    })
    result = json.load(urllib.request.urlopen(request, timeout=30))['value']
    assert 'err' in result, (name, result)
    return result['err']


def mcp_error(preview, name, args):
    """Call C4 as the preview agent, not the page creator (#126 P2.2)."""
    mcp = preview['result']['mcp']
    request = urllib.request.Request(mcp['url'], json.dumps({
        'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call',
        'params': {'name': 'deliberation_api_' + name, 'arguments': args},
    }).encode(), headers={'Authorization': 'Bearer ' + mcp['token'], 'Content-Type': 'application/json'})
    response = json.load(urllib.request.urlopen(request, timeout=30))
    return response['result']['content'][0]['text']


def main():
    started = False
    try:
        preview = serve()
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
        assert row['identity'] in page(port, 'attitudes', 'owner.self-state-access', {'space': SPACE})
        # F1.1 / F-USE-1: an over-long readable name must still allow a new
        # question and must not poison later C1 changed-event delivery.
        long_space = 'a' * 1000
        page(port, 'attitudes', 'owner.approve', {
            'space': long_space, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes'],
        })
        long_question = page(port, 'deliberation', 'api.open', {
            'space': long_space, 'subject': None, 'question': 'Can long spaces notify?', 'positions': [],
        })
        assert any(item['id'] == long_question for item in page(port, 'deliberation', 'api.list', {'space': long_space}))
        # S300: a refused kind must not poison declarations for any later space.
        # F-USE-4: another capability's subject enters only through a valid kind the participant approves.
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
        # Keep the unauthorized-write fixture paused so its first tick cannot
        # change the snapshot between the before and after reads.
        page(port, 'deliberation', 'api.pause', {'space': SPACE, 'question': later})
        roles = page(port, 'attitudes', 'api.roles', {'space': SPACE})
        assert {'proposer-claim', 'proposer-edge', 'demo-judge-claim', 'judge-claim', 'judge-edge'} <= {role['name'] for role in roles}, roles
        # F-ROL-1: declaration fields constrain what each role can read and write.
        kind = lambda suffix: f'local/deliberation#deliberation.{suffix}'
        for name, profile, item_kind, output_kind, basis in [
            ('proposer-claim', 'proposer', 'claim', 'raise', 'opinion'),
            ('proposer-edge', 'proposer', 'edge', 'raise', 'opinion'),
            ('demo-judge-claim', 'jev', 'claim', 'impression', 'assessment'),
            ('judge-claim', 'jev', 'claim', 'impression', 'assessment'),
            ('judge-edge', 'jev', 'edge', 'impression', 'assessment'),
            ('proposer-round', 'proposer', 'worklist', 'raise', 'opinion'),
            ('proposer-2-round', 'proposer-2', 'worklist', 'raise', 'opinion'),
            ('sorter-round', 'sorter', 'worklist', 'raise', 'opinion'),
        ]:
            role = require_one(roles, lambda row: row['name'] == name, name)
            assert role['identity'] == 'local/deliberation', role
            assert role['profile'] == profile and role['worklist'] == kind('worklist'), role
            assert role['item-kind'] == kind(item_kind) and role['output-kind'] == kind(output_kind), role
            assert role['basis'] == basis and role['mode'] == 'stated', role
        for name in ['judge-claim', 'judge-edge']:
            page(port, 'attitudes', 'owner.enable-role', {
                'space': SPACE, 'identity': row['identity'], 'name': name, 'enabled': True,
            })
        # S614, F-JDG-2, F-DEL-3: the scripted C8 judge can wait for C1's role on
        # this question. No proposer runs, so a refused judgment cannot spend a round.
        waiting_space = f's614-waiting-judge-{int(time.time())}'
        waiting_args = {'space': waiting_space, 'subject': None,
                        'question': 'Should the library open on Sunday?', 'positions': []}
        page_error(port, 'deliberation', 'api.open', waiting_args)
        page(port, 'attitudes', 'owner.approve', {
            'space': waiting_space, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes'],
        })
        # F-JDG-2: edge permission in this space cannot authorize the root claim.
        page(port, 'attitudes', 'owner.enable-role', {
            'space': waiting_space, 'identity': row['identity'],
            'name': 'judge-edge', 'enabled': True,
        })
        waiting_question = page(port, 'deliberation', 'api.open', waiting_args)
        waiting_node = {'space': waiting_space, 'question': waiting_question}
        page(port, 'deliberation', 'api.govern', {
            **waiting_node, 'budget': {'claims': 1, 'rounds': 1},
            'roles': [], 'judges': ['jev'], 'muted': [],
        })
        waiting_root = require_one(page(port, 'deliberation', 'api.list',
                                        {'space': waiting_space}),
                                   lambda x: x['id'] == waiting_question, 'waiting question')['roots'][0]
        def waiting_impressions():
            return page(port, 'attitudes', 'api.current', {
                'space': waiting_space,
                'kinds': ['local/deliberation#deliberation.impression'],
                'subjects': None,
            })
        # The old cap is reached after 2 + 4 + 8 seconds; remain disabled past it.
        # F-USE-2, F-JDG-1: this also proves a role enabled in another space
        # does not grant this space's role.
        time.sleep(20)
        assert not waiting_impressions(), 'judge-edge alone authorized a root claim impression'
        assert page(port, 'deliberation', 'api.exploration', waiting_node)['rounds-used'] == 0
        page(port, 'attitudes', 'owner.enable-role', {
            'space': waiting_space, 'identity': row['identity'],
            'name': 'judge-claim', 'enabled': True,
        })
        for _ in range(75):
            if waiting_impressions():
                break
            time.sleep(1)
        assert waiting_impressions(), 'same question did not receive its delayed impression'
        assert page(port, 'deliberation', 'api.exploration', waiting_node)['rounds-used'] == 0
        detail = page(port, 'deliberation', 'api.inspect', {
            'space': waiting_space, 'node': waiting_root, 'lens': {
                'voices': 'both', 'basis': 'both', 'dropped': [],
            },
        })
        assert any('jev' in entry['voice'] for entry in detail['entries']), detail
        records = page(port, 'deliberation', 'api.list', {'space': SPACE})
        assert len(records) == 2 and any(record['id'] == first for record in records)
        original = require_one(records, lambda record: record['id'] == first, 'original question')
        # F-DEL-5, #126 P2.2: each public wrapper must propagate the pure
        # mutation's refusal. Mutating `apply_*()?` to `let _ = apply_*(…)`
        # makes one of these live calls succeed or change the stored row.
        paused = require_one(records, lambda record: record['id'] == later, 'paused question')
        before_plan = page(port, 'deliberation', 'api.exploration', {'space': SPACE, 'question': later})
        for name, extra in [
            ('govern', {'budget': None, 'roles': [], 'judges': [], 'muted': []}),
            ('steer', {'node': paused['roots'][0], 'mode': 'stop'}),
            ('dismiss-round-draft', {'draft': 'missing'}),
            ('pause', {}), ('resume', {}), ('stop', {}), ('archive', {}),
        ]:
            refusal = mcp_error(preview, name, {'space': SPACE, 'question': later, **extra})
            assert 'not_creator' in refusal, (name, refusal)
            assert page(port, 'deliberation', 'api.list', {'space': SPACE}) == records, name
            assert page(port, 'deliberation', 'api.exploration', {'space': SPACE, 'question': later}) == before_plan, name
        # F-DEL-3: opening without a supplied budget chooses the documented defaults.
        assert original['budget'] == {'claims': 60, 'rounds': 1}, original
        # F-USE-1 / F-PAG-3: additive C4 governance read exposes saved settings.
        assert page(port, 'deliberation', 'api.governance', {'space': SPACE, 'question': first}) == {
            'budget': {'claims': 60, 'rounds': 1},
            'roles': ['proposer'], 'judges': ['jev'], 'muted': [],
        }
        assert page_error(port, 'deliberation', 'api.governance',
                          {'space': SPACE, 'question': 'missing'}) == 'unknown_question'
        assert page_error(port, 'deliberation', 'api.govern', {
            'space': SPACE, 'question': first, 'budget': {'claims': 0, 'rounds': 1},
            'roles': None, 'judges': None, 'muted': None,
        }) == 'invalid_budget'
        # F-TRN-1, F-TRN-3, F-TRN-4, F-TRN-5, F-TRN-6: a repeat keeps
        # one transcript and its source lines; quotes need explicit consent.
        imported = page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first,
            'text': 'Alice: Trees help because shade cools.\nEve: Buses matter.',
            'speakers': [{'speaker': 'Alice', 'target': 'self'},
                         {'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': False,
        })
        assert len(imported['lines']) == 2 and imported['lines'][0]['text'] is None, imported
        support_ids = imported['lines'][0]['nodes']
        support_edge = page(port, 'attitudes', 'api.get', {'id': page(port, 'deliberation', 'api.stance-target', {
            'space': SPACE, 'node': support_ids[2],
        })['subject']})
        assert support_edge['title'] == 'support', support_edge  # F-TRN-2: plain because remains support
        assert page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first,
            'text': 'Alice: Trees help because shade cools.\nEve: Buses matter.',
            'speakers': [{'speaker': 'Alice', 'target': 'self'},
                         {'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': False,
        }) == imported
        assert len(page(port, 'deliberation', 'api.transcripts', {
            'space': SPACE, 'question': first,
        })) == 1
        source_lines = page(port, 'deliberation', 'api.utterances', {
            'space': SPACE, 'node': imported['lines'][1]['nodes'][0],
        })
        assert source_lines == [{'transcript': imported['id'], 'turn': 2,
                                 'speaker': 'Eve', 'quote': None}], source_lines
        target = page(port, 'deliberation', 'api.stance-target', {
            'space': SPACE, 'node': imported['lines'][1]['nodes'][0],
        })
        assert target['subject'].startswith('local/deliberation#deliberation.claim:'), target
        assert target['kind'] == 'local/deliberation#deliberation.stance', target
        # F-TRN-5, F-PAG-5: unlinked imports can be inspected, stanced and linked to a root.
        side_record = page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': later, 'text': 'Eve: Unlinked bus fact.',
            'speakers': [{'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': False,
        })
        unlinked = page(port, 'deliberation', 'api.transcript-nodes', {
            'space': SPACE, 'question': later,
        })
        eve_node = side_record['lines'][0]['nodes'][0]
        assert any(node['id'] == eve_node and node['text'] == 'Unlinked bus fact' for node in unlinked), unlinked
        eve_detail = page(port, 'deliberation', 'api.inspect', {
            'space': SPACE, 'node': eve_node,
            'lens': {'voices': 'both', 'basis': 'both', 'dropped': []},
        })
        assert eve_detail['id'] == eve_node
        assert any(e['kind'].endswith('deliberation.raise') and e['voice'] == 'agent:local/deliberation'
                   and e['state'] != 'draft' and e['basis'] == 'opinion'
                   and 'transcript:' in e['provenance'] and 'turn:1;speaker:Eve' in e['provenance']
                   for e in eve_detail['entries']), eve_detail
        drafted = page(port, 'deliberation', 'api.stance', {
            'space': SPACE, 'node': eve_node, 'per-mille': 300,
            'basis': 'opinion', 'mode': 'draft',
        })
        assert drafted
        page(port, 'attitudes', 'owner.confirm', {'space': SPACE, 'decisions': [
            {'id': drafted, 'action': 'confirm', 'value': None},
        ]})
        side_target = page(port, 'deliberation', 'api.stance-target', {
            'space': SPACE, 'node': eve_node,
        })
        linked = page(port, 'attitudes', 'api.current', {
            'space': SPACE, 'kinds': [side_target['kind']],
            'subjects': [side_target['subject']],
        })
        assert len(linked) == 1 and linked[0]['author'] == 'self', linked
        # F-PAG-5: Attitudes' owner retracts the linked confirmed stance.
        page(port, 'attitudes', 'owner.retract', {'space': SPACE, 'id': linked[0]['id']})
        assert page(port, 'attitudes', 'api.current', {
            'space': SPACE, 'kinds': [side_target['kind']],
            'subjects': [side_target['subject']],
        }) == []
        assert eve_node not in {node['id'] for node in page(port, 'deliberation', 'api.map', {
            'space': SPACE, 'question': later,
            'lens': {'voices': 'both', 'basis': 'both', 'dropped': []},
        })['nodes']}
        later_root = next(row['roots'][0] for row in records if row['id'] == later)
        # F-DEL-6, F-MAP-1, F-MAP-5: reading roots are distinct, question scoped,
        # and visible as separate answers through the public C4 call.
        reading_q = 'What does access mean here?'
        reading_args = {'space': SPACE, 'subject': None, 'question': reading_q, 'readings': ['Access to a building', 'Access to services']}
        reading_id = page(port, 'deliberation', 'api.open-readings', reading_args)
        assert page(port, 'deliberation', 'api.open-readings', reading_args) == reading_id
        assert page(port, 'deliberation', 'api.open', {'space': SPACE, 'subject': None, 'question': reading_q, 'positions': []}) == reading_id
        reading_roots = require_one(page(port, 'deliberation', 'api.list', {'space': SPACE}), lambda x: x['id'] == reading_id, 'reading question')['roots']
        assert len(reading_roots) == 2 and all(r.startswith('deliberation.claim:') for r in reading_roots), reading_roots
        assert 'deliberation.claim:' + hashlib.sha256(b'access to a building').hexdigest() not in reading_roots
        reading_lens = {'voices': 'both', 'basis': 'both', 'dropped': []}
        reading_answer = page(port, 'deliberation', 'api.answer', {'space': SPACE, 'question': reading_id, 'lens': reading_lens, 'semantics': None})
        assert sorted(x['root'] for x in reading_answer) == sorted(reading_roots)
        assert page_error(port, 'deliberation', 'api.open', {'space': SPACE, 'subject': None, 'question': reading_q, 'positions': ['Yes', 'No']}) == 'mixed_positions_and_readings'
        assert page_error(port, 'deliberation', 'api.open-readings', {**reading_args, 'question': question}) == 'mixed_positions_and_readings'
        edge_to_root = page(port, 'deliberation', 'api.raise-edge', {
            'space': SPACE, 'question': later, 'polarity': 'support',
            'source': eve_node, 'target': later_root, 'mode': 'own',
        })
        assert edge_to_root and eve_node in {node['id'] for node in page(port, 'deliberation', 'api.map', {
            'space': SPACE, 'question': later,
            'lens': {'voices': 'both', 'basis': 'both', 'dropped': []},
        })['nodes']}
        # F-TRN-1: every label needs exactly one valid mapping.
        trn_args = {'space': SPACE, 'question': first, 'text': 'Bob: Night buses run.',
                    'quotes': False, 'agent': False}
        assert page_error(port, 'deliberation', 'api.import-transcript', {
            **trn_args, 'speakers': [],
        }) == 'missing_speaker_mapping'
        assert page_error(port, 'deliberation', 'api.import-transcript', {
            **trn_args, 'speakers': [{'speaker': 'Bob', 'target': 'member:Bob'}],
        }) == 'invalid_speaker_mapping'
        # F-TRN-2, F-TRN-3: rules preserve claim/reason identity and self drafts.
        alice = page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first,
            'text': 'Alice: I disagree that roads help because cars are fast.',
            'speakers': [{'speaker': 'Alice', 'target': 'self'}],
            'quotes': True, 'agent': False,
        })
        assert alice['lines'][0]['claims'] == ['roads help', 'cars are fast'], alice
        assert alice['lines'][0]['text'] == 'I disagree that roads help because cars are fast.', alice
        claim_id, reason_id, edge_id = alice['lines'][0]['nodes']
        physical = [page(port, 'deliberation', 'api.stance-target', {
            'space': SPACE, 'node': node,
        })['subject'] for node in [claim_id, reason_id, edge_id]]
        edge = page(port, 'attitudes', 'api.get', {'id': physical[2]})
        assert edge['refs'] == physical[:2][::-1], edge
        assert edge['title'] == 'attack', edge  # regress_S343_disagree_because_attacks; F-TRN-2
        drafts = page(port, 'attitudes', 'api.drafts', {'space': SPACE})
        assert any(d['subject'] == physical[0] and d['kind'].endswith('deliberation.raise') for d in drafts), drafts
        assert any(d['subject'] == physical[0] and d['kind'].endswith('deliberation.stance')
                   and d['value'] == [0, 0] for d in drafts), drafts
        alice_detail = page(port, 'deliberation', 'api.inspect', {
            'space': SPACE, 'node': claim_id,
            'lens': {'voices': 'both', 'basis': 'both', 'dropped': []},
        })
        assert any(e['kind'].endswith('deliberation.raise') and e['state'] == 'draft'
                   for e in alice_detail['entries']), alice_detail
        assert any(e['kind'].endswith('deliberation.stance') and e['state'] == 'draft'
                   and e['per-mille'] == 0 and e['basis'] == 'opinion'
                   and 'transcript:' in e['provenance'] and 'turn:1;speaker:Alice' in e['provenance']
                   for e in alice_detail['entries']), alice_detail
        for node in [claim_id, reason_id, edge_id]:
            detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': node,
                'lens': {'voices': 'both', 'basis': 'both', 'dropped': []}})
            assert any(e['kind'].endswith('deliberation.raise') and e['basis'] == 'opinion'
                       and 'transcript:' in e['provenance'] and 'turn:1;speaker:Alice' in e['provenance']
                       for e in detail['entries']), detail
        # F-MAP-4: confirming Alice's transcript draft gives her the node.
        alice_raise = require_one(drafts, lambda d: d['subject'] == physical[0]
                                  and d['kind'].endswith('deliberation.raise'), 'Alice raise')
        page(port, 'attitudes', 'owner.confirm', {'space': SPACE, 'decisions': [
            {'id': alice_raise['id'], 'action': 'confirm', 'value': None},
        ]})
        retained = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': claim_id,
            'lens': {'voices': 'both', 'basis': 'both', 'dropped': []}})
        assert any(e['kind'].endswith('deliberation.raise') and e['voice'] == 'self'
                   for e in retained['entries']), retained
        # F-USE-2: a toolset/capability caller cannot retract the person's confirmed transcript raise.
        mcp_error(preview, 'retract', {'space': SPACE, 'node': claim_id,
                  'kind': 'deliberation.raise', 'mode': 'own'})
        still_retained = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': claim_id,
            'lens': {'voices': 'both', 'basis': 'both', 'dropped': []}})
        assert any(e['kind'].endswith('deliberation.raise') and e['voice'] == 'self'
                   for e in still_retained['entries']), still_retained
        # F-TRN-2, F-TRN-4: rule stances from nobody are rejected, with a reason.
        nobody = page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first,
            'text': 'Eve: I disagree that tram fares are fair.',
            'speakers': [{'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': False,
        })
        assert nobody['rejected'] == [{'turn': 1, 'reason': 'unmapped speaker cannot give a stance'}], nobody
        empty = page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first, 'text': 'Eve: .',
            'speakers': [{'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': False,
        })
        assert empty['rejected'] == [{'turn': 1, 'reason': 'no claim found'}], empty
        # F-TRN-6: same import does not add another raise to C1 history.
        eve_subject = target['subject']
        kinds = ['local/deliberation#deliberation.raise']
        before_history = page(port, 'attitudes', 'api.history', {
            'space': SPACE, 'kinds': kinds, 'subjects': [eve_subject],
        })
        assert page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first,
            'text': 'Alice: Trees help because shade cools.\nEve: Buses matter.',
            'speakers': [{'speaker': 'Alice', 'target': 'self'},
                         {'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': False,
        }) == imported
        after_history = page(port, 'attitudes', 'api.history', {
            'space': SPACE, 'kinds': kinds, 'subjects': [eve_subject],
        })
        assert after_history == before_history
        # F-TRN-5, F-TRN-6: changed consent is explicit, and withdrawal hides quotes.
        assert page_error(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first,
            'text': 'Alice: I disagree that roads help because cars are fast.',
            'speakers': [{'speaker': 'Alice', 'target': 'nobody'}],
            'quotes': True, 'agent': False,
        }) == 'transcript_mapping_changed'
        assert page_error(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first,
            'text': 'Alice: I disagree that roads help because cars are fast.',
            'speakers': [{'speaker': 'Alice', 'target': 'self'}],
            'quotes': False, 'agent': False,
        }) == 'transcript_quote_consent_changed'
        withdrawn = next(record for record in page(port, 'deliberation', 'api.transcripts', {
            'space': SPACE, 'question': first,
        }) if record['id'] == alice['id'])
        assert all(line['text'] is None for line in withdrawn['lines']), withdrawn
        assert all(line['quote'] is None for line in page(port, 'deliberation', 'api.utterances', {
            'space': SPACE, 'node': claim_id,
        })), withdrawn
        # F-TRN-2: consented agent extraction uses the scripted C5 cassette.
        agent_text = 'Eve: Our buses need lanes.'
        extractor_input = extractor_subject('Eve', 'Our buses need lanes.')
        page(port, 'agent', 'script.install', {
            'profile': 'extractor', 'subject': extractor_input,
            'answer': compact([{'type': 'text', 'text': compact({'items': [
                {'turn': 1, 'claim': 'Bus lanes cut delays',
                 'because': 'Buses avoid traffic', 'stance': 800}]})}]),
            'failed': False,
        })
        extracted = page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first, 'text': agent_text,
            'speakers': [{'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': True,
        })
        assert len(extracted['lines'][0]['nodes']) == 4, extracted  # F-TRN-2: agent because adds a reason and support edge.
        assert 'Buses avoid traffic' in extracted['lines'][0]['claims'], extracted
        agent_nodes = extracted['lines'][0]['nodes']
        agent_subjects = {node: page(port, 'attitudes', 'api.get', {'id': page(port, 'deliberation', 'api.stance-target', {
            'space': SPACE, 'node': node,
        })['subject']}) for node in agent_nodes}
        agent_claim = require_one(agent_nodes, lambda node: agent_subjects[node]['title'] == 'Bus lanes cut delays', 'agent claim')
        agent_reason = require_one(agent_nodes, lambda node: agent_subjects[node]['title'] == 'Buses avoid traffic', 'agent reason')
        agent_support = require_one(agent_nodes, lambda node: agent_subjects[node]['title'] == 'support'
                                    and agent_subjects[node]['refs'] == [agent_subjects[agent_reason]['id'], agent_subjects[agent_claim]['id']], 'agent support edge')
        for node in [agent_claim, agent_reason, agent_support]:
            detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': node,
                'lens': {'voices': 'both', 'basis': 'both', 'dropped': []}})
            assert any(entry['kind'].endswith('deliberation.raise') and entry['basis'] == 'opinion'
                       and 'extractor:agent' in entry['provenance'] and 'transcript:' in entry['provenance']
                       for entry in detail['entries']), detail
        assert extracted['rejected'] == [{'turn': 1, 'reason': 'unmapped speaker cannot give a stance'}], extracted
        # F-TRN-6: a repeat with agent consent returns the cached extraction.
        assert page(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first, 'text': agent_text,
            'speakers': [{'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': True,
        }) == extracted
        assert page_error(port, 'deliberation', 'api.import-transcript', {
            'space': SPACE, 'question': first, 'text': agent_text,
            'speakers': [{'speaker': 'Eve', 'target': 'nobody'}],
            'quotes': False, 'agent': False,
        }) == 'transcript_agent_consent_changed'
        # F-TRN-2: a failed C5 turn is an error and may be retried.
        failed_subject = extractor_subject('Eve', 'Night buses are empty.')
        page(port, 'agent', 'script.install', {
            'profile': 'extractor', 'subject': failed_subject,
            'answer': compact([{'type': 'text', 'text': compact({'items': []})}]),
            'failed': True,
        })
        failed_args = {'space': SPACE, 'question': first,
                       'text': 'Eve: Night buses are empty.',
                       'speakers': [{'speaker': 'Eve', 'target': 'nobody'}],
                       'quotes': False, 'agent': True}
        assert page_error(port, 'deliberation', 'api.import-transcript', failed_args).startswith('extractor_failed:')
        page(port, 'agent', 'script.install', {
            'profile': 'extractor', 'subject': failed_subject,
            'answer': compact([{'type': 'text', 'text': compact({'items': [
                {'turn': 1, 'claim': 'Night buses have empty seats'}]})}]),
            'failed': False,
        })
        recovered = page(port, 'deliberation', 'api.import-transcript', failed_args)
        assert 'Night buses have empty seats' in recovered['lines'][0]['claims'], recovered
        roots = original['roots']
        replay_item = page(port, 'deliberation', 'api.demo-item', {'space': SPACE, 'node': roots[0]})
        assert replay_item.startswith('local/deliberation#deliberation.claim:'), replay_item
        lens = {'voices': 'both', 'basis': 'both', 'dropped': []}
        shared = {'space': SPACE, 'question': first, 'lens': lens}
        opinion_shared = {**shared, 'lens': {**lens, 'basis': 'opinion'}}
        initial = page(port, 'deliberation', 'api.answer', {**opinion_shared, 'semantics': None})
        assert page_error(port, 'deliberation', 'api.answer', {**shared, 'semantics': 'unknown-layer'}) == 'unsupported_semantics'
        assert page(port, 'deliberation', 'api.answer', {**opinion_shared, 'semantics': 'dfquad-1'}) == initial
        assert page_error(port, 'deliberation', 'api.govern', {
            'space': SPACE, 'question': first, 'budget': None,
            'roles': ['extractor'], 'judges': None, 'muted': None,
        }) == 'unsupported_role:extractor'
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
        second_opinion = {**second_shared, 'lens': opinion_shared['lens']}
        second_map = page(port, 'deliberation', 'api.map', second_shared)
        assert not set(roots) & {x['id'] for x in second_map['nodes']}, second_map
        assert [x['per-mille'] for x in page(port, 'deliberation', 'api.answer', {**second_opinion, 'semantics': None})] == [500, 500]
        claim = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': first, 'text': 'Trees lower summer heat',
            'target': roots[0], 'polarity': 'support', 'mode': 'own',
        })
        shared_claim = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': second, 'text': 'Trees lower summer heat',
            'target': second_roots[0], 'polarity': 'support', 'mode': 'own',
        })
        assert claim == shared_claim
        second_raised = page(port, 'deliberation', 'api.answer', {**second_opinion, 'semantics': None})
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
        raised = page(port, 'deliberation', 'api.answer', {**opinion_shared, 'semantics': 'dfquad-1'})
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
        before = page(port, 'deliberation', 'api.answer', {**opinion_shared, 'semantics': None})
        # F-USE-2: a caller draft has no effect until the participant confirms it.
        assert before == raised, (before, raised)
        page(port, 'attitudes', 'owner.confirm', {'space': SPACE, 'decisions': [
            {'id': draft, 'action': 'confirm', 'value': None},
        ]})
        # S463: Jev's assessment of each root (F-JDG-2) now lands as soon as the durable round's
        # awaited C8 call returns, at a time this script does not control; the opinion lens
        # isolates the confirmed stance, so the read holds whether or not it has landed.
        after = page(port, 'deliberation', 'api.answer', {**opinion_shared, 'semantics': None})
        assert {x['root']: x['per-mille'] for x in after} == {
            roots[0]: 850, roots[1]: 500,
        }, after
        # F-CRD-8: compare named layers with research only after a stance moves the answer.
        # The opinion lens keeps this check independent of Jev's assessment.
        catalog = page(port, 'deliberation', 'api.research', opinion_shared)
        assert {row['node'] for row in catalog}.issuperset(roots), catalog
        for layer in ('wlo', 'jnb', 'woe', 'glo', 'euler', 'qe', 'mlp'):
            layer_answer = page(port, 'deliberation', 'api.answer', {**opinion_shared, 'semantics': layer})
            assert all(row['semantics'] == layer for row in layer_answer), layer_answer
            assert any(row['per-mille'] != 500 for row in layer_answer), layer_answer
            assert [row['per-mille'] for row in layer_answer] == [
                next(reading['per-mille'] for reading in next(item for item in catalog if item['node'] == row['root'])['readings'] if reading['semantics'] == layer)
                for row in layer_answer
            ]
        separate = page(port, 'deliberation', 'api.answer', {**second_opinion, 'semantics': None})
        assert {x['root']: x['per-mille'] for x in separate} == {
            second_roots[0]: 625, second_roots[1]: 500,
        }, separate
        person = page(port, 'deliberation', 'api.answer', {
            **shared, 'lens': {'voices': 'people', 'basis': 'both', 'dropped': []}, 'semantics': None,
        })
        assert person == after, person
        # S360: an outside caller judges once the creator enables it (the page is the caller here).
        no = second_roots[1]
        def no_answer(**lens_fields):
            rows = page(port, 'deliberation', 'api.answer', {
                **second_shared, 'lens': {**lens, **lens_fields}, 'semantics': None,
            })
            return require_one(rows, lambda x: x['root'] == no, 'No root')['per-mille']
        def govern_judges(judges, muted):
            page(port, 'deliberation', 'api.govern', {
                'space': SPACE, 'question': second, 'budget': None,
                'roles': None, 'judges': judges, 'muted': muted,
            })
        # S463: Jev judges each new node in the round's own time, in the capability voice an
        # outside judge's impression also uses (known limit, S360). Let Jev's one judgment of
        # this node land first, so that it cannot replace the caller's impressions below.
        for _ in range(80):
            jev_entries = [e for e in page(port, 'deliberation', 'api.inspect', {
                'space': SPACE, 'node': no, 'lens': lens})['entries'] if 'judge:jev;' in e['provenance']]
            if jev_entries:
                break
            time.sleep(0.25)
        assert jev_entries, 'Jev never judged the second question'
        impression = {'space': SPACE, 'question': second, 'node': no, 'per-mille': 900, 'model': 'scripted-1'}
        # F-JDG-1: a caller the creator did not enable as a judge is refused.
        assert page_error(port, 'deliberation', 'api.impression', impression) == 'judge_not_enabled'
        assert no_answer() == 500
        govern_judges(['jev', 'caller:page'], [])
        assert page_error(port, 'deliberation', 'api.impression', {**impression, 'node': roots[0]}) == 'node_not_in_question'
        assert page_error(port, 'deliberation', 'api.raise-edge', {
            'space': SPACE, 'question': second, 'polarity': 'support',
            'source': 'unknown-node', 'target': no, 'mode': 'own',
        }) == 'node_missing'  # F-USE-4: a nonexistent node is refused
        assert page_error(port, 'deliberation', 'api.impression', {**impression, 'per-mille': 1001}) == 'impression_out_of_range'
        # F-USE-1, F-JDG-1: the impression through C4 is stored as an assessment naming its judge.
        page(port, 'deliberation', 'api.impression', impression)
        detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': no, 'lens': lens})
        judged = require_one(detail['entries'], lambda e: 'judge:caller:page;' in e['provenance'], 'outside impression')
        assert judged['basis'] == 'assessment' and judged['per-mille'] == 900, judged
        assert 'judge:caller:page;participant:page;relay:outside:' in judged['provenance'], judged
        # F-JDG-2: an impression is an assessment; a lens of opinions only leaves it out.
        assert no_answer() == 700
        assert no_answer(basis='assessment') == 700
        assert no_answer(basis='opinion') == 500
        def f_del_5_muted_voice_drops_and_restores_answer():
            # F-DEL-5: this live read fails if governance's mute is ignored.
            govern_judges(None, [judged['voice']])
            saved = page(port, 'deliberation', 'api.governance', {
                'space': SPACE, 'question': second,
            })
            assert saved['judges'] == ['jev', 'caller:page'] and saved['muted'] == [judged['voice']], saved
            assert no_answer() == 500
            assert require_one(page(port, 'deliberation', 'api.map', second_shared)['nodes'],
                               lambda x: x['id'] == no, 'No node')['credence'] == 500
            govern_judges(None, [])
            assert no_answer() == 700
        f_del_5_muted_voice_drops_and_restores_answer()
        # F-DEL-5, F-ROL-1: switching judges off drops their impressions; on again restores them.
        govern_judges([], None)
        assert no_answer() == 500
        govern_judges(['jev', 'caller:page'], None)
        assert no_answer() == 700
        # F-JDG-3: "outside my knowledge" counts one half.
        page(port, 'deliberation', 'api.impression', {**impression, 'per-mille': None})
        assert no_answer() == 500
        detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': no, 'lens': lens})
        assert any(e['provenance'].endswith(';outside-knowledge') for e in detail['entries']), detail
        govern_judges([], None)
        # F-STN-1: through the page API, a newer self stance replaces the older; retract removes it.
        for value in (300, 700):
            page(port, 'deliberation', 'api.stance', {
                'space': SPACE, 'node': no, 'per-mille': value, 'basis': 'opinion', 'mode': 'own',
            })
        assert no_answer() == 700
        detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': no, 'lens': lens})
        stances = [e for e in detail['entries'] if e['kind'].endswith('deliberation.stance')]
        assert [(e['voice'], e['per-mille']) for e in stances] == [('self', 700)], stances
        # F-STN-3: a stance is an opinion unless marked an assessment.
        assert stances[0]['basis'] == 'opinion' and no_answer(basis='assessment') == 500, stances
        page(port, 'deliberation', 'api.stance', {
            'space': SPACE, 'node': no, 'per-mille': 700, 'basis': 'assessment', 'mode': 'own',
        })
        assert no_answer(basis='assessment') == 700 and no_answer(basis='opinion') == 500
        page(port, 'deliberation', 'api.retract', {
            'space': SPACE, 'node': no, 'kind': 'deliberation.stance', 'mode': 'own',
        })
        assert no_answer() == 500
        assert page_error(port, 'deliberation', 'api.retract', {
            'space': SPACE, 'node': no, 'kind': 'deliberation.stance', 'mode': 'own',
        }) == 'page_stance_not_found'
        detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': no, 'lens': lens})
        assert not any(e['kind'].endswith('deliberation.stance') for e in detail['entries']), detail
        # F-MAP-3: a node is in the map only while it is raised and reaches a root through edges.
        loose = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': second, 'text': 'Sunday staff cost extra',
            'target': None, 'polarity': None, 'mode': 'own',
        })
        def second_nodes():
            return {x['id'] for x in page(port, 'deliberation', 'api.map', second_shared)['nodes']}
        assert loose not in second_nodes()
        linked_claim = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': second, 'text': 'Sunday staff cost extra',
            'target': no, 'polarity': 'support', 'mode': 'own',
        })
        assert linked_claim == loose and loose in second_nodes()
        page(port, 'deliberation', 'api.retract', {
            'space': SPACE, 'node': loose, 'kind': 'deliberation.raise', 'mode': 'own',
        })
        assert loose not in second_nodes()
        assert page_error(port, 'deliberation', 'api.retract', {
            'space': SPACE, 'node': loose, 'kind': 'deliberation.raise', 'mode': 'own',
        }) == 'page_raise_not_found'
        # F-MAP-4 (#123 F1.1): another wording is a new claim. Confirming a
        # draft puts its first claim in the person's voice; a new page raise is theirs too.
        a_claim = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': second, 'text': 'Sunday hours suit shift workers',
            'target': no, 'polarity': 'support', 'mode': 'draft',
        })
        a_drafts = page(port, 'attitudes', 'api.drafts', {'space': SPACE})
        page(port, 'attitudes', 'owner.confirm', {'space': SPACE, 'decisions': [
            {'id': d['id'], 'action': 'confirm', 'value': None} for d in a_drafts
        ]})
        def a_raises():
            detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': a_claim, 'lens': lens})
            return [e for e in detail['entries'] if e['kind'].endswith('deliberation.raise')]
        def a_node():
            nodes = page(port, 'deliberation', 'api.map', second_shared)['nodes']
            return require_one(nodes, lambda x: x['id'] == a_claim, "author A's claim")
        a_before, a_raises_before = a_node(), a_raises()
        assert a_before['text'] == 'Sunday hours suit shift workers', a_before
        assert len(a_raises_before) == 1 and a_raises_before[0]['author'] == 'self', a_raises_before
        # B's other words are a new claim beside A's, never a change of A's.
        b_claim = page(port, 'deliberation', 'api.raise-claim', {
            'space': SPACE, 'question': second, 'text': 'Sunday hours suit only some shift workers',
            'target': no, 'polarity': 'support', 'mode': 'own',
        })
        assert b_claim != a_claim and {a_claim, b_claim} <= second_nodes()
        # S630 F-USE-2: a toolset caller's `own` does not retract A's confirmed self raise.
        mcp_error(preview, 'retract', {'space': SPACE, 'node': a_claim,
                  'kind': 'deliberation.raise', 'mode': 'own'})
        assert a_raises() == a_raises_before, a_raises()
        mcp_error(preview, 'stance', {'space': SPACE, 'node': a_claim,
                  'per-mille': 600, 'basis': 'opinion', 'mode': 'own'})
        a_detail = page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': a_claim, 'lens': lens})
        assert [e['voice'] for e in a_detail['entries'] if e['kind'].endswith('deliberation.stance')] == ['agent:local/deliberation'], a_detail
        # F-PAG-5: the person can now retract that confirmed self raise on this page.
        page(port, 'deliberation', 'api.retract', {
            'space': SPACE, 'node': a_claim, 'kind': 'deliberation.raise', 'mode': 'own',
        })
        assert a_claim not in second_nodes()
        # S309: the capability seeds and replays its own cassette before live writes.
        demo_space = 'demo'
        demo_row = page(port, 'attitudes', 'owner.access', {'space': demo_space})
        page(port, 'attitudes', 'owner.approve', {
            'space': demo_space, 'identity': row['identity'],
            'reads': row['declared-reads'], 'writes': row['declared-writes'],
        })
        # #187: leave the SPACE rounds live; run-demo must own its commit conflicts.
        assert page_error(port, 'deliberation', 'api.run-demo', {'space': demo_space}) == 'role_disabled'
        # F-PAG-6: a person may spend time in Attitudes before enabling roles.
        # A refused preview remains readable but cannot start proposer or Jev work.
        refused = require_one(page(port, 'deliberation', 'api.list', {'space': demo_space}),
                              lambda item: item['title'] == 'Should our street plant shade trees?', 'refused preview')
        refused_args = {'space': demo_space, 'question': refused['id']}
        refused_plan = page(port, 'deliberation', 'api.exploration', refused_args)
        assert refused_plan['state'] != 'exploring' and refused_plan['rounds-used'] == 0, refused_plan
        time.sleep(2)
        refused_plan = page(port, 'deliberation', 'api.exploration', refused_args)
        assert refused_plan['state'] != 'exploring' and refused_plan['rounds-used'] == 0, refused_plan
        assert not page(port, 'attitudes', 'api.current', {
            'space': demo_space, 'kinds': ['local/deliberation#deliberation.impression'], 'subjects': None,
        }), 'refused preview asked Jev to judge'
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
        assert demo_record['state'] == 'exploring', demo_record  # F-PAG-6: retry resumes the refused preview.
        demo_root = demo_record['roots'][0]
        demo_shared = {'space': demo_space, 'question': demo_question, 'lens': lens}
        for _ in range(10):
            demo_map = page(port, 'deliberation', 'api.map', demo_shared)
            if any(x['kind'] == 'edge' for x in demo_map['nodes']):
                break
            time.sleep(1)
        assert any(x['kind'] == 'edge' for x in demo_map['nodes']), demo_map
        from demo_fixture import bound_recording
        proposal = bound_recording('cassette.json', 'local/deliberation')['answer']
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
        for name in ['judge-claim', 'judge-edge']:
            page(port, 'attitudes', 'owner.enable-role', {
                'space': role_space, 'identity': row['identity'], 'name': name, 'enabled': True,
            })
        role_record = require_one(page(port, 'deliberation', 'api.list', {'space': role_space}), lambda x: x['id'] == role_question, 'role question')
        role_item = page(port, 'deliberation', 'api.demo-item', {
            'space': role_space, 'node': role_record['roots'][0],
        })
        # S336: a round asks the proposer on its own round item.
        subject = proposer_round(role_args['question'], role_args['question'])
        response = answer({'text': 'Evening swimmers need access', 'polarity': 'support'})
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': subject, 'answer': response, 'failed': False,
        })
        page(port, 'attitudes', 'owner.enable-role', {
            'space': role_space, 'identity': row['identity'],
            'name': 'proposer-round', 'enabled': True,
        })
        role_shared = {'space': role_space, 'question': role_question, 'lens': lens}
        role_node = {'space': role_space, 'question': role_question}
        # F-ROL-3: the C5 answer waits as a private draft; the map gains nothing before confirmation.
        confirm_drafts(port, role_node)
        role_map = page(port, 'deliberation', 'api.map', role_shared)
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
        second_subject = proposer_round(role_args['question'], 'Evening swimmers need access')
        second_response = answer({'text': 'Lane hours can be shared', 'polarity': 'support'})
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': second_subject, 'answer': second_response, 'failed': False,
        })
        page(port, 'deliberation', 'api.govern', {**role_node, 'budget': {'claims': 60, 'rounds': 2},
                                                 'roles': None, 'judges': None, 'muted': None})
        saved_governance = page(port, 'deliberation', 'api.governance', role_node)
        assert saved_governance['budget'] == {'claims': 60, 'rounds': 2}, saved_governance
        assert saved_governance['roles'] == ['proposer'], saved_governance
        assert saved_governance['judges'] == ['jev'] and saved_governance['muted'] == [], saved_governance
        page(port, 'deliberation', 'api.steer', {**role_node, 'node': proposed['id'], 'mode': 'expand'})
        # S555-1 F-MAP-3 F-ROL-3: keep the target's raise but cut its only path to a root.
        # Confirmation must refuse before publishing an invisible new claim or edge.
        for _ in range(80):
            waiting = page(port, 'deliberation', 'api.round-progress', role_node)
            if waiting and waiting['drafts']:
                break
            time.sleep(.25)
        assert waiting and waiting['drafts'], waiting
        first_edge = require_one(role_map['nodes'], lambda node: node['kind'] == 'edge', 'first round edge')
        # A toolset caller keeps deliberation's agent voice; the person's page
        # cannot retract this role edge as if the person had raised it.
        mcp_error(preview, 'retract', {
            'space': role_space, 'node': first_edge['id'], 'kind': 'deliberation.raise', 'mode': 'own',
        })
        cut_map = page(port, 'deliberation', 'api.map', role_shared)
        assert proposed['id'] not in {node['id'] for node in cut_map['nodes']}, cut_map
        refused = page_error(port, 'deliberation', 'api.confirm-round-draft', {
            **role_node, 'draft': waiting['drafts'][0]['id'],
        })
        assert refused == 'node_missing', refused
        assert {node['id'] for node in page(port, 'deliberation', 'api.map', role_shared)['nodes']} == {
            node['id'] for node in cut_map['nodes']
        }
        # Restore the same edge and let the existing round assertions continue.
        page(port, 'deliberation', 'api.raise-claim', {
            'space': role_space, 'question': role_question, 'text': proposed['text'],
            'target': role_record['roots'][0], 'polarity': 'support', 'mode': 'own',
        })
        confirm_drafts(port, role_node)
        second_map = page(port, 'deliberation', 'api.map', role_shared)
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
        # S336: two proposers in turn, the second seeing the first's, then the sorter.
        sorted_space = 's336-sorted'
        sorted_q = 'Should the park stay lit at night?'
        sorted_args = {'space': sorted_space, 'subject': None, 'question': sorted_q, 'positions': []}
        page_error(port, 'deliberation', 'api.open', sorted_args)
        sorted_access = require_one(page(port, 'attitudes', 'owner.access', {'space': sorted_space}), lambda x: x['identity'] == row['identity'], 'sorted access')
        page(port, 'attitudes', 'owner.approve', {
            'space': sorted_space, 'identity': row['identity'],
            'reads': sorted_access['declared-reads'], 'writes': sorted_access['declared-writes'],
        })
        first_turn = [{'text': 'Lit paths deter crime', 'polarity': 'support'},
                      {'text': 'Lights cost the city money', 'polarity': 'attack'}]
        second_turn = [{'text': 'Dark parks feel unsafe', 'polarity': 'attack'},
                       {'text': 'Night lights disturb nesting birds', 'polarity': 'attack'}]
        earlier = [{'by': 'proposer', **p} for p in first_turn]
        everyone = earlier + [{'by': 'proposer-2', **p} for p in second_turn]
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': proposer_round(sorted_q, sorted_q),
            'answer': answer({'proposals': first_turn}), 'failed': False,
        })
        # F-EXP-1: the mock answers the second proposer only on the subject that holds the first's.
        page(port, 'agent', 'script.install', {
            'profile': 'proposer-2', 'subject': proposer_round(sorted_q, sorted_q, earlier, by='proposer-2'),
            'answer': answer({'proposals': second_turn}), 'failed': False,
        })
        for name in ('proposer-round', 'proposer-2-round', 'sorter-round'):
            page(port, 'attitudes', 'owner.enable-role', {
                'space': sorted_space, 'identity': row['identity'], 'name': name, 'enabled': True,
            })
        sorted_question = page(port, 'deliberation', 'api.open', sorted_args)
        sorted_node = {'space': sorted_space, 'question': sorted_question}
        page(port, 'deliberation', 'api.pause', sorted_node)
        sorted_root = require_one(page(port, 'deliberation', 'api.list', {'space': sorted_space}), lambda x: x['id'] == sorted_question, 'sorted question')['roots'][0]
        assert page(port, 'deliberation', 'api.proposals', {**sorted_node, 'node': sorted_root}) == []
        assert page_error(port, 'deliberation', 'api.proposals', {**sorted_node, 'question': 'missing', 'node': sorted_root}) == 'unknown_question'
        page(port, 'agent', 'script.install', {
            'profile': 'sorter',
            'subject': round_subject('sorter round 1', {
                'role': 'sorter', 'question': sorted_q, 'target': {'kind': 'claim', 'text': sorted_q},
                'ask': rust_const('SORT_ASK'), 'proposals': everyone,
                'nodes': [{'id': sorted_root, 'kind': 'claim', 'text': sorted_q}],
            }),
            'answer': answer({'sorted': [{'proposal': 0, 'outcome': 'add'}, {'proposal': 1, 'outcome': 'drop'},
                                         {'proposal': 2, 'outcome': 'other-side'}]}),
            'failed': False,
        })
        # F-ROL-1: the creator names two proposers and the sorter.
        page(port, 'deliberation', 'api.govern', {**sorted_node, 'budget': None,
                                                 'roles': ['proposer', 'proposer-2', 'sorter'], 'judges': [], 'muted': None})
        page(port, 'deliberation', 'api.resume', sorted_node)
        for _ in range(20):
            rows = page(port, 'deliberation', 'api.proposals', {**sorted_node, 'node': sorted_root})
            if rows:
                break
            time.sleep(1)
        # F-ROL-3: kept proposals wait as drafts until the creator confirms them.
        assert [r['outcome'] for r in rows] == ['draft', 'drop', 'draft', 'draft'], rows
        confirm_drafts(port, sorted_node)
        rows = page(port, 'deliberation', 'api.proposals', {**sorted_node, 'node': sorted_root})
        # F-EXP-3: every proposal shows what it became.
        assert [(r['proposer'], r['text'], r['outcome']) for r in rows] == [
            ('proposer', 'Lit paths deter crime', 'add'),
            ('proposer', 'Lights cost the city money', 'drop'),
            ('proposer-2', 'Dark parks feel unsafe', 'other-side'),
            ('proposer-2', 'Night lights disturb nesting birds', 'add'),
        ], rows
        sorted_map = page(port, 'deliberation', 'api.map', {**sorted_node, 'lens': lens})
        texts = {x['text']: x for x in sorted_map['nodes'] if x['kind'] == 'claim'}
        assert 'Lights cost the city money' not in texts, sorted_map
        flipped = texts['Dark parks feel unsafe']
        assert require_one(rows, lambda r: r['outcome'] == 'other-side', 'flipped row')['node'] == flipped['id']
        assert any(x['kind'] == 'edge' and x['source'] == flipped['id'] and x['polarity'] == 'support'
                   for x in sorted_map['nodes']), sorted_map
        assert any(x['kind'] == 'edge' and x['source'] == texts['Night lights disturb nesting birds']['id']
                   and x['polarity'] == 'attack' for x in sorted_map['nodes']), sorted_map
        assert require_one(rows, lambda r: r['outcome'] == 'drop', 'dropped row')['node'] is None
        # F-DEL-4: stop lets the round in flight finish, then nothing more is added.
        stop_q = 'Should the park close at dusk?'
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': proposer_round(stop_q, stop_q),
            'answer': answer({'proposals': [{'text': 'Dusk closing saves staff hours', 'polarity': 'support'}]}),
            'failed': False,
        })
        stop_question = page(port, 'deliberation', 'api.open', {**sorted_args, 'question': stop_q})
        stop_node = {'space': sorted_space, 'question': stop_question}
        page(port, 'deliberation', 'api.govern', {**stop_node, 'budget': {'claims': 60, 'rounds': 5},
                                                 'roles': ['proposer', 'proposer-2', 'sorter'], 'judges': [], 'muted': None})
        for _ in range(20):
            if page(port, 'deliberation', 'api.exploration', stop_node)['now']:
                break
            time.sleep(0.25)
        page(port, 'deliberation', 'api.stop', stop_node)
        stop_root = require_one(page(port, 'deliberation', 'api.list', {'space': sorted_space}), lambda x: x['id'] == stop_question, 'stop question')['roots'][0]
        for _ in range(20):
            stop_rows = page(port, 'deliberation', 'api.proposals', {**stop_node, 'node': stop_root})
            if stop_rows:
                break
            time.sleep(1)
        # proposer-2 and the sorter have no script: after stop they are skipped, not retried.
        assert [(r['proposer'], r['outcome']) for r in stop_rows] == [('proposer', 'draft')], stop_rows
        confirm_drafts(port, stop_node)
        stop_rows = page(port, 'deliberation', 'api.proposals', {**stop_node, 'node': stop_root})
        assert [(r['proposer'], r['outcome']) for r in stop_rows] == [('proposer', 'add')], stop_rows
        stopped_map = page(port, 'deliberation', 'api.map', {**stop_node, 'lens': lens})
        time.sleep(3)
        assert page(port, 'deliberation', 'api.map', {**stop_node, 'lens': lens}) == stopped_map
        stop_plan = page(port, 'deliberation', 'api.exploration', stop_node)
        assert stop_plan['stopped'] == 'creator' and stop_plan['now'] is None and stop_plan['rounds-used'] == 1, stop_plan
        # F-DEL-4, F-DEL-5: disabling every proposer during an active round must
        # still let that round land. The script arrives after roles go off, so
        # the old roles-only tick filter leaves proposals empty forever.
        off_q = 'Should the pool open at dawn?'
        off_question = page(port, 'deliberation', 'api.open', {**sorted_args, 'question': off_q})
        off_node = {'space': sorted_space, 'question': off_question}
        page(port, 'deliberation', 'api.govern', {**off_node, 'budget': {'claims': 60, 'rounds': 5},
                                                 'roles': ['proposer'], 'judges': [], 'muted': None})
        off_root = require_one(page(port, 'deliberation', 'api.list', {'space': sorted_space}),
                               lambda x: x['id'] == off_question, 'roles-off question')['roots'][0]
        for _ in range(20):
            if page(port, 'deliberation', 'api.exploration', off_node)['now']:
                break
            time.sleep(0.25)
        assert page(port, 'deliberation', 'api.exploration', off_node)['now'], 'round never started'
        assert page(port, 'deliberation', 'api.proposals', {**off_node, 'node': off_root}) == []
        page(port, 'deliberation', 'api.govern', {**off_node, 'budget': None,
                                                 'roles': [], 'judges': None, 'muted': None})
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': proposer_round(off_q, off_q),
            'answer': answer({'proposals': [{'text': 'Dawn swims suit commuters', 'polarity': 'support'}]}),
            'failed': False,
        })
        for _ in range(25):
            off_rows = page(port, 'deliberation', 'api.proposals', {**off_node, 'node': off_root})
            if off_rows:
                break
            time.sleep(1)
        assert [(r['proposer'], r['text'], r['outcome']) for r in off_rows] == [
            ('proposer', 'Dawn swims suit commuters', 'draft')], off_rows
        confirm_drafts(port, off_node)
        off_rows = page(port, 'deliberation', 'api.proposals', {**off_node, 'node': off_root})
        assert [(r['proposer'], r['text'], r['outcome']) for r in off_rows] == [
            ('proposer', 'Dawn swims suit commuters', 'add')], off_rows
        off_plan = page(port, 'deliberation', 'api.exploration', off_node)
        assert off_plan['rounds-used'] == 1 and off_plan['now'] is None, off_plan
        # F-PAG-6: the page's typed open/govern composition uses the scripted
        # C5 provider and C8 fake. No recorded replay enters this question.
        live_text = 'Should our block add a rain garden?'
        live_id = page(port, 'deliberation', 'api.open', {
            'space': role_space, 'subject': None, 'question': live_text, 'positions': [],
        })
        live_args = {'space': role_space, 'question': live_id}
        for profile in ['proposer', 'proposer-2']:
            page(port, 'agent', 'script.install', {
                'profile': profile, 'subject': proposer_round(live_text, live_text, by=profile),
                'answer': answer({'text': f'{profile} says gardens absorb runoff', 'polarity': 'support'}),
                'failed': False,
            })
            page(port, 'attitudes', 'owner.enable-role', {
                'space': role_space, 'identity': row['identity'],
                'name': f'{profile}-round', 'enabled': True,
            })
        page(port, 'deliberation', 'api.govern', {
            **live_args, 'budget': {'claims': 4, 'rounds': 1},
            'roles': ['proposer', 'proposer-2'], 'judges': ['jev'], 'muted': [],
        })
        for _ in range(20):
            live_map = page(port, 'deliberation', 'api.map', {**live_args, 'lens': lens})
            live_plan = page(port, 'deliberation', 'api.exploration', live_args)
            if live_plan['stopped'] == 'budget':
                break
            time.sleep(1)
        assert live_plan['stopped'] == 'budget' and live_plan['rounds-used'] == 1, live_plan
        confirm_drafts(port, live_args)
        live_map = page(port, 'deliberation', 'api.map', {**live_args, 'lens': lens})
        assert any(node['kind'] == 'edge' for node in live_map['nodes']), live_map
        assert not any('recorded' in str(node) for node in live_map['nodes']), live_map
        live_root = require_one(page(port, 'deliberation', 'api.list', {'space': role_space}),
                                lambda item: item['id'] == live_id, 'typed live question')['roots'][0]
        live_detail = page(port, 'deliberation', 'api.inspect', {'space': role_space, 'node': live_root, 'lens': lens})
        assert any('judge:jev;' in entry['provenance'] and 'recorded' not in entry['provenance']
                   for entry in live_detail['entries']), live_detail
        # F-PAG-6: a refused offline replay in this live space cannot orphan
        # its newly opened question and make api.list fail for every question.
        for replay_role in ['proposer-claim', 'demo-judge-claim']:
            page(port, 'attitudes', 'owner.enable-role', {
                'space': role_space, 'identity': row['identity'], 'name': replay_role, 'enabled': True,
            })
        live_list = page(port, 'deliberation', 'api.list', {'space': role_space})
        assert page_error(port, 'deliberation', 'api.run-demo', {'space': role_space}) == 'live_attitudes_present'
        assert page(port, 'deliberation', 'api.list', {'space': role_space}) == live_list
        # F-EXP-3: the tick reads governed judges, not a hard-coded Jev list.
        off_space = 's392-judge-off'
        off_open = {
            'space': off_space, 'subject': None, 'question': 'Should the judge stay off?', 'positions': [],
        }
        assert page_error(port, 'deliberation', 'api.open', off_open) == 'not_granted'
        off_access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': off_space}))
        page(port, 'attitudes', 'owner.approve', {
            'space': off_space, 'identity': off_access['identity'],
            'reads': off_access['declared-reads'], 'writes': off_access['declared-writes'],
        })
        off_id = page(port, 'deliberation', 'api.open', off_open)
        page(port, 'deliberation', 'api.govern', {
            'space': off_space, 'question': off_id, 'budget': None,
            'roles': [], 'judges': [], 'muted': [],
        })
        time.sleep(2)
        off_items = page(port, 'deliberation', 'api.worklist', {
            'space': off_space, 'question': off_id, 'lens': lens,
        })
        assert not any('judge not available' in item['detail'] for item in off_items), off_items
        off_root = require_one(page(port, 'deliberation', 'api.list', {'space': off_space}),
                               lambda item: item['id'] == off_id, 'judge-off question')['roots'][0]
        off_detail = page(port, 'deliberation', 'api.inspect', {'space': off_space, 'node': off_root, 'lens': lens})
        assert not any('judge:jev;' in item['provenance'] for item in off_detail['entries']), off_detail
        on_id = page(port, 'deliberation', 'api.open', {
            'space': off_space, 'subject': None,
            'question': 'Should the judge now run?', 'positions': [],
        })
        page(port, 'deliberation', 'api.govern', {
            'space': off_space, 'question': on_id, 'budget': None,
            'roles': [], 'judges': ['jev'], 'muted': [],
        })
        on_root = require_one(page(port, 'deliberation', 'api.list', {'space': off_space}),
                              lambda item: item['id'] == on_id, 'judge-on question')['roots'][0]
        for _ in range(10):
            on_items = page(port, 'deliberation', 'api.worklist', {
                'space': off_space, 'question': on_id, 'lens': lens,
            })
            on_detail = page(port, 'deliberation', 'api.inspect', {
                'space': off_space, 'node': on_root, 'lens': lens,
            })
            if any('judge not available' in item['detail'] for item in on_items) or any(
                'judge:jev;' in item['provenance'] for item in on_detail['entries']
            ):
                break
            time.sleep(1)
        assert any('judge not available' in item['detail'] for item in on_items) or any(
            'judge:jev;' in item['provenance'] for item in on_detail['entries']
        ), (on_items, on_detail)
        # F-PAG-6, regress_S392_role_refused_preview_leaves_no_question_in_live_space.
        # A live space without replay roles must not gain a paused preview.
        live_preview_space = f'regress-s392-live-{int(time.time())}'
        live_access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': live_preview_space}))
        page(port, 'attitudes', 'owner.approve', {
            'space': live_preview_space, 'identity': live_access['identity'],
            'reads': live_access['declared-reads'], 'writes': live_access['declared-writes'],
        })
        live_question = page(port, 'deliberation', 'api.open', {
            'space': live_preview_space, 'subject': None,
            'question': 'Should our block add a rain garden?', 'positions': [],
        })
        live_root = page(port, 'deliberation', 'api.list', {'space': live_preview_space})[0]['roots'][0]
        page(port, 'deliberation', 'api.raise-claim', {
            'space': live_preview_space, 'question': live_question,
            'text': 'Rain gardens absorb runoff', 'target': live_root,
            'polarity': 'support', 'mode': 'own',
        })
        assert page_error(port, 'deliberation', 'api.run-demo', {'space': live_preview_space}) == 'role_disabled'
        titles = [item['title'] for item in page(port, 'deliberation', 'api.list', {'space': live_preview_space})]
        assert titles == ['Should our block add a rain garden?'], titles
        # F-EXP-8, regress_S392_disabled_second_proposer_is_named.
        second_space = f'regress-s392-p2-{int(time.time())}'
        second_access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': second_space}))
        page(port, 'attitudes', 'owner.approve', {
            'space': second_space, 'identity': second_access['identity'],
            'reads': second_access['declared-reads'], 'writes': second_access['declared-writes'],
        })
        for name in ['proposer-round', 'proposer-claim', 'proposer-edge', 'demo-judge-claim']:
            page(port, 'attitudes', 'owner.enable-role', {
                'space': second_space, 'identity': second_access['identity'],
                'name': name, 'enabled': True,
            })
        # S463: roles run through C5 with the creator's own allowance; proposer-2 has no answer
        # in the scripted provider, so its turn fails typed while the first proposer's lands.
        page(port, 'agent', 'script.install', {
            'profile': 'proposer',
            'subject': proposer_round('Should our town add bus lanes?', 'Should our town add bus lanes?'),
            'answer': answer({'text': 'Bus lanes speed commutes', 'polarity': 'support'}),
            'failed': False,
        })
        second_question = page(port, 'deliberation', 'api.open', {
            'space': second_space, 'subject': None,
            'question': 'Should our town add bus lanes?', 'positions': [],
        })
        # F-DEL-5, F-EXP-8: govern before the first durable step freezes its roles.
        page(port, 'deliberation', 'api.govern', {
            'space': second_space, 'question': second_question,
            'budget': {'claims': 4, 'rounds': 1}, 'roles': ['proposer', 'proposer-2'],
            'judges': ['jev'], 'muted': [],
        })
        # Prepare a fresh preview. No competing write is deliberately started
        # during run-demo; this does not prove the question's round is still in flight.
        recorded_space = f's476-recorded-{int(time.time())}'
        recorded_access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': recorded_space}))
        page(port, 'attitudes', 'owner.approve', {
            'space': recorded_space, 'identity': recorded_access['identity'],
            'reads': recorded_access['declared-reads'], 'writes': recorded_access['declared-writes'],
        })
        saved = page(port, 'deliberation', 'api.governance', {
            'space': second_space, 'question': second_question,
        })
        assert saved == {'budget': {'claims': 4, 'rounds': 1}, 'roles': ['proposer', 'proposer-2'], 'judges': ['jev'], 'muted': []}, saved
        # F-DEL-5: the typed refusal returns through C4 without a raw host commit error.
        # The round may have ended before this call reaches the host (S558 AR2.1).
        assert page_error(port, 'deliberation', 'api.run-demo', {'space': recorded_space}) == 'role_disabled'
        failures = []
        for _ in range(30):
            failures = [item['detail'] for item in page(port, 'deliberation', 'api.worklist', {
                'space': second_space, 'question': second_question, 'lens': lens,
            }) if item['kind'] == 'failure' and 'skipped' in item['detail']]
            if failures:
                break
            time.sleep(1)
        assert failures and all(detail.startswith('proposer-2 skipped') for detail in failures), failures
        # F-EXP-10: the failed role step keeps its typed kind.
        assert all('refused:' in detail for detail in failures), failures
        # regress_S476_tick_recorded_root_clears_proposer_skips (#146, F-EXP-8).
        # Keep the replay separate from run-demo: run-demo consumes its recording
        # before the timer can tick, while owner.replay leaves it for that tick.
        recorded_row = require_one(page(port, 'deliberation', 'api.list', {'space': recorded_space}),
                                   lambda item: item['title'] == 'Should our street plant shade trees?',
                                   'recorded question')
        recorded_question, recorded_root = recorded_row['id'], recorded_row['roots'][0]
        recorded_args = {'space': recorded_space, 'question': recorded_question}
        page(port, 'deliberation', 'api.govern', {
            **recorded_args, 'budget': {'claims': 60, 'rounds': 2},
            'roles': ['proposer', 'sorter'], 'judges': [], 'muted': [],
        })
        page(port, 'attitudes', 'owner.enable-role', {
            'space': recorded_space, 'identity': recorded_access['identity'],
            'name': 'proposer-round', 'enabled': True,
        })
        recorded_title = recorded_row['title']
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': proposer_round(recorded_title, recorded_title),
            'answer': answer({'text': 'Trees shade summer walks', 'polarity': 'support'}),
            'failed': False,
        })
        def recorded_skips():
            return [item['detail'] for item in page(port, 'deliberation', 'api.worklist',
                    {**recorded_args, 'lens': lens})
                    if item['kind'] == 'failure' and ' skipped' in item['detail']]
        page(port, 'deliberation', 'api.resume', recorded_args)
        for _ in range(20):
            skips = recorded_skips()
            if any(detail.startswith('sorter skipped') for detail in skips):
                break
            time.sleep(1)
        assert any(detail.startswith('sorter skipped') for detail in skips), skips
        page(port, 'deliberation', 'api.pause', recorded_args)
        for _ in range(15):
            first_rows = page(port, 'deliberation', 'api.proposals', {**recorded_args, 'node': recorded_root})
            if first_rows:
                break
            time.sleep(1)
        assert first_rows, 'the first round did not finish while paused'
        # S463: the C5 prompt of the next round on the root is the same body, so the scripted
        # provider now fails that turn to have the proposer skipped (F-EXP-8).
        page(port, 'agent', 'script.install', {
            'profile': 'proposer', 'subject': proposer_round(recorded_title, recorded_title),
            'answer': answer({'text': 'Trees shade summer walks', 'polarity': 'support'}),
            'failed': True,
        })
        page(port, 'deliberation', 'api.govern', {
            **recorded_args, 'budget': None,
            'roles': ['proposer', 'proposer-2', 'sorter'], 'judges': None, 'muted': None,
        })
        page(port, 'deliberation', 'api.steer', {**recorded_args, 'node': recorded_root, 'mode': 'expand'})
        page(port, 'deliberation', 'api.resume', recorded_args)
        for _ in range(20):
            skips = recorded_skips()
            if any(detail.startswith('proposer skipped') for detail in skips):
                break
            time.sleep(1)
        assert any(detail.startswith('proposer skipped') for detail in skips), skips
        page(port, 'deliberation', 'api.pause', recorded_args)
        for _ in range(15):
            skips = recorded_skips()
            if all(any(detail.startswith(f'{role} skipped') for detail in skips)
                   for role in ('proposer', 'proposer-2', 'sorter')):
                break
            time.sleep(1)
        assert all(any(detail.startswith(f'{role} skipped') for detail in skips)
                   for role in ('proposer', 'proposer-2', 'sorter')), skips
        # #155, F-EXP-8: a further tick without a recorded root must keep the skips.
        # The round is waiting on drafts, so its number need not advance. Enable Jev while
        # paused and wait for its new C1 impression: it can only land after a resumed tick.
        def recorded_impressions():
            return page(port, 'attitudes', 'api.history', {
                'space': recorded_space,
                'kinds': ['local/deliberation#deliberation.impression'],
                'subjects': None,
            })
        before_impressions = len(recorded_impressions())
        for name in ['judge-claim', 'judge-edge']:
            page(port, 'attitudes', 'owner.enable-role', {
                'space': recorded_space, 'identity': recorded_access['identity'],
                'name': name, 'enabled': True,
            })
        page(port, 'deliberation', 'api.govern', {
            **recorded_args, 'budget': None, 'roles': None,
            'judges': ['jev'], 'muted': None,
        })
        page(port, 'deliberation', 'api.resume', recorded_args)
        for _ in range(20):
            impressions = recorded_impressions()
            if len(impressions) > before_impressions:
                break
            time.sleep(1)
        assert len(impressions) > before_impressions, 'no subsequent judge tick was observed'
        # A C1 impression can precede the runner's state commit. Keep checking
        # past that commit window so this proves the later tick retained the skips.
        for _ in range(12):
            skips = recorded_skips()
            assert all(any(detail.startswith(f'{role} skipped') for detail in skips)
                       for role in ('proposer', 'proposer-2', 'sorter')), skips
            time.sleep(.25)
        page(port, 'deliberation', 'api.pause', recorded_args)
        page(port, 'attitudes', 'owner.demo-space', {'space': recorded_space, 'enabled': True})
        page(port, 'attitudes', 'owner.enable-role', {
            'space': recorded_space, 'identity': recorded_access['identity'],
            'name': 'proposer-claim', 'enabled': True,
        })
        recorded_item = page(port, 'deliberation', 'api.demo-item', {
            'space': recorded_space, 'node': recorded_root,
        })
        page(port, 'attitudes', 'owner.replay', {
            'space': recorded_space, 'identity': recorded_access['identity'],
            'name': 'proposer-claim', 'item': recorded_item,
            'value': list(json.dumps({'text': 'Shade trees cool the pavement', 'polarity': 'support'}).encode()),
        })
        page(port, 'deliberation', 'api.resume', recorded_args)
        for _ in range(15):
            skips = recorded_skips()
            if not any(detail.startswith(('proposer skipped', 'proposer-2 skipped')) for detail in skips):
                break
            time.sleep(1)
        assert not any(detail.startswith(('proposer skipped', 'proposer-2 skipped')) for detail in skips), skips
        assert any(detail.startswith('sorter skipped') for detail in skips), skips
        from regress_S583_question_inspect import check as check_question_inspect
        from regress_S583_transcript_detail import check as check_transcript_detail
        check_question_inspect(port)
        check_transcript_detail(port)
        print('C4 live contracts: typed live demo, idempotent open, DF-QuAD, confirmed draft, outside impression and muting, recorded preview passed')
    finally:
        if started:
            stop()


if __name__ == '__main__':
    main()
