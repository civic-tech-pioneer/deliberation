"""regress_S386_offline_preview_after_role_wait (TECHNICAL 6 Demo seed)."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from preview import serve, stop
from c4_contracts import page, page_error, deliberation_access, require_one
SPACE = f'regress-s386-preview-{int(time.time())}'
def main():
    port = serve()['result']['api'].split(':')[2].split('/')[0]
    assert page_error(port, 'deliberation', 'api.run-demo', {'space': SPACE}) == 'not_granted'
    row = deliberation_access(page(port, 'attitudes', 'owner.access', {'space': SPACE}))
    page(port, 'attitudes', 'owner.approve', {'space': SPACE, 'identity': row['identity'],
         'reads': row['declared-reads'], 'writes': row['declared-writes']})
    assert page_error(port, 'deliberation', 'api.run-demo', {'space': SPACE}) == 'role_disabled'
    opened = require_one(page(port, 'deliberation', 'api.list', {'space': SPACE}),
                         lambda item: item['title'] == 'Should our street plant shade trees?', 'refused preview')
    plan = page(port, 'deliberation', 'api.exploration', {'space': SPACE, 'question': opened['id']})
    assert plan['state'] != 'exploring' and plan['rounds-used'] == 0, plan
    time.sleep(8)  # the person walks to Attitudes and finds the two roles
    waited = page(port, 'deliberation', 'api.exploration', {'space': SPACE, 'question': opened['id']})
    assert waited['state'] != 'exploring' and waited['rounds-used'] == 0, waited
    assert not page(port, 'attitudes', 'api.current', {'space': SPACE,
        'kinds': ['local/deliberation#deliberation.impression'], 'subjects': None})
    for name in ['proposer-claim', 'demo-judge-claim']:
        page(port, 'attitudes', 'owner.enable-role', {'space': SPACE, 'identity': row['identity'], 'name': name, 'enabled': True})
    result = page(port, 'deliberation', 'api.run-demo', {'space': SPACE})
    assert any(item['id'] == result for item in page(port, 'deliberation', 'api.list', {'space': SPACE}))
try:
    main()
finally:
    stop()
