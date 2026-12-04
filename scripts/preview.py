"""Start the page's live preview with each provider registered once (design/TECHNICAL.md section 5).

The page and the foundation both import the agent provider, so each needs its own local provider file;
both name the one scripted mock of the sibling agentic-harness checkout, under the slug `agent`, and no
other entry names a mock. Any earlier provider file is set aside for the start and put back after it,
so a stale second registration cannot reach the preview. Like check.sh, it removes ui-src/node_modules
first: watane-dev refuses npm's executable symlinks in a mod folder (`npm ci` in ui-src brings it back).

    python3 scripts/preview.py          # prints the page URL, e.g. http://deliberation.localhost:<port>/
    python3 scripts/preview.py --stop   # stops the preview and deletes its data
"""
import contextlib
import shutil
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MOCK = '../agentic-harness/mock'
# Paths are relative to the mod folder that holds the file; every sibling sits beside this checkout.
PROVIDERS = {
    ROOT: {'attitudes': '../attitudes', 'agent': MOCK, 'system-one': '../system-one/fake'},
    ROOT.parent / 'attitudes': {'agent': MOCK},
}


def registrations(providers=None):
    """Each mod folder's providers that resolve to the mock, as (mod, slug, folder) triples."""
    mock = (ROOT / MOCK).resolve()
    return [(mod, slug, folder) for mod, entries in (providers or PROVIDERS).items()
            for slug, folder in entries.items() if (mod / folder).resolve() == mock]


@contextlib.contextmanager
def providers():
    """Write the provider files for the preview and restore whatever was there before."""
    files = {mod / '.watane-dev.json': entries for mod, entries in PROVIDERS.items()}
    prior = {path: path.read_bytes() if path.exists() else None for path in files}
    try:
        for path, entries in files.items():
            path.write_text(json.dumps({'local_providers': entries}, indent=2) + '\n')
        yield
    finally:
        for path, content in prior.items():
            if content is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(content)


def serve():
    """Start (or reuse) the preview; return watane-dev's JSON result."""
    shutil.rmtree(ROOT / 'ui-src/node_modules', ignore_errors=True)
    with providers():
        run = subprocess.run(['watane-dev', 'serve', '--json', '--dir', str(ROOT)], capture_output=True, text=True)
    assert run.returncode == 0, run.stdout + run.stderr
    preview = json.loads(run.stdout.splitlines()[-1])
    assert preview['ok'], preview
    return preview


def stop():
    subprocess.run(['watane-dev', 'serve', '--stop', '--dir', str(ROOT)], check=True, stdout=subprocess.DEVNULL)


def main(argv):
    if argv[1:] == ['--stop']:
        stop()
        print('preview stopped')
        return
    page = next(row['url'] for row in serve()['result']['pages'] if row['local'] == 'deliberation')
    print(page)


if __name__ == '__main__':
    main(sys.argv)
