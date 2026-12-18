"""F1.1: shared-node detail uses the viewed question's governance (TECHNICAL 5)."""

import hashlib
import time

from c4_contracts import deliberation_access, page, page_error, require_one
from preview import serve, stop


def question_key(text):
    canonical = ' '.join(text.split()).removesuffix('.').lower()
    subject = 'deliberation.claim:' + hashlib.sha256(canonical.encode()).hexdigest()
    return hashlib.sha256(subject.encode()).hexdigest()


def impressions(detail):
    return [entry for entry in detail['entries'] if entry['kind'].endswith('deliberation.impression')]


def check(port):
    space = f's583-inspect-{time.time_ns()}'
    alice_text = 'Should staff extend the evening desk?'
    other_text = next(text for i in range(100) if question_key(
        text := f'Another desk question {i}?') < question_key(alice_text))
    def opened(text):
        args = {'space': space, 'subject': None, 'question': text, 'positions': []}
        return page(port, 'deliberation', 'api.open', args)
    assert page_error(port, 'deliberation', 'api.open', {
        'space': space, 'subject': None, 'question': alice_text, 'positions': [],
    }) == 'not_granted'
    access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': space}))
    page(port, 'attitudes', 'owner.approve', {
        'space': space, 'identity': access['identity'],
        'reads': access['declared-reads'], 'writes': access['declared-writes'],
    })
    alice = opened(alice_text)
    page(port, 'deliberation', 'api.pause', {'space': space, 'question': alice})
    def govern(question, muted):
        page(port, 'deliberation', 'api.govern', {
            'space': space, 'question': question, 'budget': None,
            'roles': [], 'judges': ['caller:page'], 'muted': muted,
        })
    govern(alice, [])
    root_a = require_one(page(port, 'deliberation', 'api.list', {'space': space}),
                         lambda row: row['id'] == alice, 'Alice question')['roots'][0]
    node = page(port, 'deliberation', 'api.raise-claim', {
        'space': space, 'question': alice, 'text': 'Staff are available',
        'target': root_a, 'polarity': 'support', 'mode': 'own',
    })
    assert page_error(port, 'deliberation', 'api.impression', {
        'space': space, 'question': alice, 'node': node, 'per-mille': 900, 'model': 'm',
    }) == 'role_disabled'
    for name in ['judge-claim', 'judge-edge']:
        page(port, 'attitudes', 'owner.enable-role', {
            'space': space, 'identity': access['identity'], 'name': name, 'enabled': True,
        })
    page(port, 'deliberation', 'api.impression', {
        'space': space, 'question': alice, 'node': node, 'per-mille': 900, 'model': 'm',
    })
    def inspect(question):
        return page(port, 'deliberation', 'api.inspect-question', {
            'space': space, 'question': question, 'node': node,
            'lens': {'voices': 'both', 'basis': 'both', 'dropped': []},
        })
    voice = impressions(inspect(alice))[0]['voice']
    govern(alice, [voice])
    assert impressions(inspect(alice)) == []
    other = opened(other_text)
    page(port, 'deliberation', 'api.pause', {'space': space, 'question': other})
    govern(other, [])
    root_other = require_one(page(port, 'deliberation', 'api.list', {'space': space}),
                             lambda row: row['id'] == other, 'other question')['roots'][0]
    page(port, 'deliberation', 'api.raise-edge', {
        'space': space, 'question': other, 'polarity': 'support',
        'source': node, 'target': root_other, 'mode': 'own',
    })
    assert impressions(inspect(alice)) == [], 'Alice mute must survive another question'
    assert len(impressions(inspect(other))) == 1, 'other question must keep its own view'
    assert impressions(page(port, 'deliberation', 'api.inspect', {
        'space': space, 'node': node,
        'lens': {'voices': 'both', 'basis': 'both', 'dropped': []},
    })) == [], 'unscoped inspect must not expose a muted impression'
    govern(alice, [])
    shared = impressions(page(port, 'deliberation', 'api.inspect', {
        'space': space, 'node': node,
        'lens': {'voices': 'both', 'basis': 'both', 'dropped': []},
    }))
    assert len(shared) == 1 and 'participant:multiple-questions' in shared[0]['provenance'], shared
    print('regress_S583_question_inspect: passed')


def main():
    preview = serve()
    try:
        port = preview['result']['api'].split(':')[2].split('/')[0]
        check(port)
    finally:
        stop()


if __name__ == '__main__':
    main()
