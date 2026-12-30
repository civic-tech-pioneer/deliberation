"""Bind only owner fields of the public recorded demo template (TECHNICAL 5–6)."""

from copy import deepcopy
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOCAL = 'local/deliberation'


def bound_recording(name: str, installed_identity: str) -> dict:
    template = json.loads((ROOT / 'scripts/fixtures/demo' / name).read_text())
    recording = deepcopy(template)
    if recording['identity'] != LOCAL or not recording['subject']['kind'].startswith(LOCAL + '#'):
        raise ValueError('recording owner does not match deliberation template')
    recording['identity'] = installed_identity
    recording['subject']['kind'] = installed_identity + recording['subject']['kind'][len(LOCAL):]
    return recording
