"""Transcript-only detail never exposes impressions from another question."""

import time

from c4_contracts import deliberation_access, page, require_one
from preview import serve, stop


LENS = {'voices': 'both', 'basis': 'both', 'dropped': []}


def impressions(detail):
    return [entry for entry in detail['entries'] if entry['kind'].endswith('deliberation.impression')]


def main():
    started = False
    try:
        preview = serve()
        started = True
        port = preview['result']['api'].split(':')[2].split('/')[0]
        space = f's583-transcript-detail-{time.time_ns()}'
        def opened(text):
            return page(port, 'deliberation', 'api.open', {
                'space': space, 'subject': None, 'question': text, 'positions': [],
            })
        try:
            opened('Probe?')
        except AssertionError:
            pass
        access = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': space}))
        page(port, 'attitudes', 'owner.approve', {
            'space': space, 'identity': access['identity'],
            'reads': access['declared-reads'], 'writes': access['declared-writes'],
        })
        alice = opened('Should staff extend the evening desk?')
        other = opened('Should the library open on Sundays?')
        for question in (alice, other):
            page(port, 'deliberation', 'api.pause', {'space': space, 'question': question})
        for name in ('judge-claim', 'judge-edge'):
            page(port, 'attitudes', 'owner.enable-role', {
                'space': space, 'identity': access['identity'], 'name': name, 'enabled': True,
            })
        def govern(question, judges, muted):
            page(port, 'deliberation', 'api.govern', {
                'space': space, 'question': question, 'budget': None,
                'roles': [], 'judges': judges, 'muted': muted,
            })
        govern(other, ['caller:page'], [])
        root = require_one(page(port, 'deliberation', 'api.list', {'space': space}),
                           lambda row: row['id'] == other, 'other')['roots'][0]
        node = page(port, 'deliberation', 'api.raise-claim', {
            'space': space, 'question': other, 'text': 'Staff are available',
            'target': root, 'polarity': 'support', 'mode': 'own',
        })
        page(port, 'deliberation', 'api.impression', {
            'space': space, 'question': other, 'node': node, 'per-mille': 900, 'model': 'm',
        })
        def inspect(question):
            return page(port, 'deliberation', 'api.inspect-question', {
                'space': space, 'question': question, 'node': node, 'lens': LENS,
            })
        voice = impressions(inspect(other))[0]['voice']
        govern(alice, ['caller:page'], [voice])
        page(port, 'deliberation', 'api.import-transcript', {
            'space': space, 'question': alice, 'text': 'Bob: Staff are available.',
            'speakers': [{'speaker': 'Bob', 'target': 'nobody'}], 'quotes': False, 'agent': False,
        })
        assert impressions(inspect(alice)) == [], 'muted impression shown in transcript detail'
        govern(alice, [], [])
        assert impressions(inspect(alice)) == [], 'non-judge impression shown in transcript detail'
        assert len(impressions(inspect(other))) == 1, 'active map detail lost its impression'
        print('regress_S583_transcript_detail: passed')
    finally:
        if started:
            stop()


if __name__ == '__main__':
    main()
