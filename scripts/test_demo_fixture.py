"""Keep the capability's compiled replay answers aligned with the public cassette."""
import json
import re
import unittest
from pathlib import Path
from demo_fixture import bound_recording

ROOT = Path(__file__).resolve().parents[1]


class DemoFixtureTest(unittest.TestCase):
    def test_s651_r0b_unbound_templates_are_not_shipped_as_page_assets(self):
        self.assertFalse((ROOT / 'ui-src/public/demo').exists())
        self.assertFalse((ROOT / 'ui/demo').exists())

    def test_s651_ac4_only_owner_fields_bind_in_recorded_demo(self):
        for name in ('cassette.json', 'judge.json'):
            local = bound_recording(name, 'local/deliberation')
            published = bound_recording(name, 'publisher-key/deliberation')
            self.assertEqual(published['identity'], 'publisher-key/deliberation')
            self.assertEqual(published['subject']['kind'], 'publisher-key/deliberation#deliberation.claim')
            for field in ('answer', 'space', 'role', 'profile'):
                self.assertEqual(published[field], local[field])
            self.assertEqual(published['subject']['title'], local['subject']['title'])
    def test_rust_replay_answers_match_public_cassettes(self):
        source = (ROOT / 'logic/src/demo.rs').read_text()
        proposal = re.search(r'const PROPOSAL:.*?br#"(.*?)"#;', source, re.S)
        judge = re.search(r'const JUDGE:.*?=\s*&\[(.*?)\];', source, re.S)
        self.assertIsNotNone(proposal)
        self.assertIsNotNone(judge)
        rust_proposal = proposal.group(1).encode()
        rust_judge = bytes(int(value.strip()) for value in judge.group(1).split(','))
        cassette = json.loads((ROOT / 'scripts/fixtures/demo/cassette.json').read_text())
        judge_cassette = json.loads((ROOT / 'scripts/fixtures/demo/judge.json').read_text())
        self.assertEqual(rust_proposal, bytes(cassette['answer']))
        self.assertEqual(rust_judge, bytes(judge_cassette['answer']))


if __name__ == '__main__':
    unittest.main()
