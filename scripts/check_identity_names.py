"""Reject pinned installation names in production logic and page code (TECHNICAL 5)."""

from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
LITERAL = 'local/deliberation'
bad = []
for path in (ROOT / 'logic/src').glob('*.rs'):
    source = path.read_text().split('#[cfg(test)]\nmod tests', 1)[0]
    if path.name == 'lib.rs':
        source = re.sub(r'#\[cfg\(test\)\]\s*\{.*?\}\s*#\[cfg\(not\(test\)\)\]', '#[cfg(not(test))]', source, flags=re.S)
    if LITERAL in source:
        bad.append(path.relative_to(ROOT).as_posix())
for path in (ROOT / 'ui-src/src').glob('*.ts*'):
    if not re.search(r'\.test\.tsx?$', path.name) and LITERAL in path.read_text():
        bad.append(path.relative_to(ROOT).as_posix())
if bad:
    print('pinned installation identity in production source: ' + ', '.join(bad), file=sys.stderr)
    sys.exit(1)
