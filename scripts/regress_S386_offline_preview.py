"""regress_S386_offline_preview_after_live_keeps_list (TECHNICAL 6 Demo seed)."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from preview import serve, stop
from c4_contracts import page, page_error, deliberation_access
SPACE = f'regress-s386-{int(time.time())}'
def main():
    preview = serve()
    port = preview['result']['api'].split(':')[2].split('/')[0]
    # A first open declares C4 access in a fresh space before Attitudes can approve it.
    page_error(port, 'deliberation', 'api.open', {'space': SPACE, 'subject': None,
               'question': 'Should the pool open at dawn?', 'positions': []})
    row = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': SPACE}))
    page(port, 'attitudes', 'owner.approve', {'space': SPACE, 'identity': row['identity'],
         'reads': row['declared-reads'], 'writes': row['declared-writes']})
    # The approved retry declares the replay roles before they can be enabled.
    page(port, 'deliberation', 'api.open', {'space': SPACE, 'subject': None,
         'question': 'Should the pool open at dawn?', 'positions': []})
    for name in ['proposer-claim', 'demo-judge-claim']:
        page(port, 'attitudes', 'owner.enable-role', {'space': SPACE, 'identity': row['identity'], 'name': name, 'enabled': True})
    live = page(port, 'deliberation', 'api.open', {'space': SPACE, 'subject': None, 'question': 'Should the pool open at dawn?', 'positions': []})
    page(port, 'deliberation', 'api.govern', {'space': SPACE, 'question': live, 'budget': {'claims': 4, 'rounds': 1},
         'roles': ['proposer', 'proposer-2'], 'judges': ['jev'], 'muted': []})
    for _ in range(20):
        if page(port, 'attitudes', 'api.current', {'space': SPACE, 'kinds': ['local/deliberation#deliberation.impression'], 'subjects': None}):
            break
        time.sleep(1)
    assert page_error(port, 'deliberation', 'api.run-demo', {'space': SPACE}) == 'live_attitudes_present'
    listed = page(port, 'deliberation', 'api.list', {'space': SPACE})
    assert any(record['id'] == live for record in listed), listed
try:
    main()
finally:
    stop()
