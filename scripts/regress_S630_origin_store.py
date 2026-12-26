"""F-PAG-7/F-MAP-5: read and retract a store written by origin/main C4 (TECHNICAL 7)."""
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.parse import urlparse

from c4_contracts import page, page_error

ROOT = Path(__file__).resolve().parents[1]
# This parent predates S630; origin/main will contain S630 after the slice merges.
PRE_S630_COMMIT = 'f6f7ce283b28d170c6d916338ca7a1b45bef663c'
SPACE = 's630-origin-store'
LENS = {'voices': 'both', 'basis': 'both', 'dropped': []}


def command(*args, env=None):
    result = subprocess.run(args, cwd=ROOT, env=env, text=True, capture_output=True, timeout=360)
    assert result.returncode == 0, (args, result.stdout, result.stderr)
    return result.stdout.strip()


def start(mod, env):
    output = command(sys.executable, str(mod / 'scripts/preview.py'), env=env)
    return urlparse(output.splitlines()[-1]).port


def home(cache, port):
    for run in (cache / 'previews').glob('*/home/run.json'):
        if json.loads(run.read_text())['port'] == port:
            return run.parent
    raise AssertionError(f'preview home missing for {port}')


def stop_process(home_dir):
    run = home_dir / 'run.json'
    os.kill(json.loads(run.read_text())['pid'], signal.SIGTERM)
    for _ in range(100):
        if not run.exists():
            return
        time.sleep(0.1)
    raise AssertionError(f'preview did not stop: {run}')


def reads(port, question, root, claim):
    args = {'space': SPACE, 'question': question, 'lens': LENS}
    return {
        'list': page(port, 'deliberation', 'api.list', {'space': SPACE}),
        'map': page(port, 'deliberation', 'api.map', args),
        'answer': page(port, 'deliberation', 'api.answer', {**args, 'semantics': None}),
        'root': page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': root, 'lens': LENS}),
        'claim': page(port, 'deliberation', 'api.inspect', {'space': SPACE, 'node': claim, 'lens': LENS}),
    }


def main():
    with tempfile.TemporaryDirectory(prefix='.s630-origin-', dir=ROOT.parent) as temp:
        temp = Path(temp)
        # Provider paths are relative to each mod, so both detached checkouts
        # sit beside attitudes and get distinct preview homes and stores.
        old = ROOT.parent / f'{temp.name}-checkout'
        current = ROOT.parent / f'{temp.name}-current-checkout'
        cache = Path(os.environ.get('WATANE_DEV_CACHE') or
                     Path(os.environ.get('XDG_CACHE_HOME', Path.home() / '.cache')) / 'watane-dev')
        env = {**os.environ, 'WATANE_DEV_CACHE': str(cache)}
        try:
            present = subprocess.run(['git', 'cat-file', '-e', f'{PRE_S630_COMMIT}^{{commit}}'],
                                     cwd=ROOT, text=True, capture_output=True)
            if present.returncode != 0:
                raise RuntimeError(f'pre-S630 fixture commit {PRE_S630_COMMIT} is unavailable; fetch the full repository history')
            command('git', 'worktree', 'add', '--detach', str(old), PRE_S630_COMMIT)
            command('git', 'worktree', 'add', '--detach', str(current), 'HEAD')
            old_port = start(old, env)
            old_home = home(cache, old_port)
            args = {'space': SPACE, 'subject': None, 'question': 'Should the town plant trees?', 'positions': ['Yes', 'No']}
            assert page_error(old_port, 'deliberation', 'api.open', args) == 'not_granted'
            access = page(old_port, 'attitudes', 'owner.access', {'space': SPACE})
            grant = next(row for row in access if row['identity'] == 'local/deliberation')
            page(old_port, 'attitudes', 'owner.approve', {'space': SPACE, 'identity': grant['identity'],
                'reads': grant['declared-reads'], 'writes': grant['declared-writes']})
            question = page(old_port, 'deliberation', 'api.open', args)
            roots = page(old_port, 'deliberation', 'api.list', {'space': SPACE})[0]['roots']
            claim = page(old_port, 'deliberation', 'api.raise-claim', {'space': SPACE, 'question': question,
                'text': 'Trees cool streets', 'target': roots[0], 'polarity': 'support', 'mode': 'own'})
            page(old_port, 'deliberation', 'api.stance', {'space': SPACE, 'node': roots[0],
                'per-mille': 730, 'basis': 'opinion', 'mode': 'own'})
            page(old_port, 'deliberation', 'api.stance', {'space': SPACE, 'node': roots[1],
                'per-mille': 620, 'basis': 'opinion', 'mode': 'draft'})
            before = reads(old_port, question, roots[0], claim)
            assert any(row['voice'] == 'agent:local/deliberation' for row in before['claim']['entries'])
            stop_process(old_home)
            current_port = start(current, env)
            current_home = home(cache, current_port)
            assert current_home != old_home, 'old and new previews must have separate stores'
            stop_process(current_home)
            shutil.copyfile(old_home / 'state/state.redb', current_home / 'state/state.redb')
            current_port = start(current, env)
            after = reads(current_port, question, roots[0], claim)
            assert after == before, {'before': before, 'after': after}
            draft_detail = page(current_port, 'deliberation', 'api.inspect', {
                'space': SPACE, 'node': roots[1], 'lens': LENS})
            assert any(row['state'] == 'draft' and row['per-mille'] == 620 for row in draft_detail['entries'])
            # F-PAG-5/F1.2: an old direct page raise retains its agent voice until taken back.
            page(current_port, 'deliberation', 'api.retract', {'space': SPACE, 'node': claim,
                'kind': 'deliberation.raise', 'mode': 'own'})
            assert claim not in {row['id'] for row in page(current_port, 'deliberation', 'api.map',
                {'space': SPACE, 'question': question, 'lens': LENS})['nodes']}
            assert page_error(current_port, 'deliberation', 'api.retract', {'space': SPACE,
                'node': claim, 'kind': 'deliberation.raise', 'mode': 'own'}) == 'page_raise_not_found'
            print('regress_S630_origin_store: old reads, voices, draft and take-back passed')
        finally:
            for mod in (current, old):
                if mod.exists():
                    try:
                        subprocess.run(['watane-dev', 'serve', '--stop', '--dir', str(mod)], env=env,
                                       text=True, capture_output=True, timeout=30, check=False)
                    except (OSError, subprocess.TimeoutExpired):
                        pass
            for checkout in (current, old):
                subprocess.run(['git', 'worktree', 'remove', '--force', str(checkout)], cwd=ROOT,
                               text=True, capture_output=True, check=False)
                shutil.rmtree(checkout, ignore_errors=True)
            subprocess.run(['git', 'worktree', 'prune', '--expire', 'now'], cwd=ROOT,
                           text=True, capture_output=True, check=False)


if __name__ == '__main__':
    main()
