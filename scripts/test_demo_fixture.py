"""Keep the capability's compiled replay answers aligned with the public cassette."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class DemoFixtureTest(unittest.TestCase):
    def test_rust_replay_answers_match_public_cassettes(self):
        source = (ROOT / 'logic/src/demo.rs').read_text()
        proposal = re.search(r'const PROPOSAL:.*?br#"(.*?)"#;', source, re.S)
        judge = re.search(r'const JUDGE:.*?=\s*&\[(.*?)\];', source, re.S)
        self.assertIsNotNone(proposal)
        self.assertIsNotNone(judge)
        rust_proposal = proposal.group(1).encode()
        rust_judge = bytes(int(value.strip()) for value in judge.group(1).split(','))
        cassette = json.loads((ROOT / 'ui-src/public/demo/cassette.json').read_text())
        judge_cassette = json.loads((ROOT / 'ui-src/public/demo/judge.json').read_text())
        self.assertEqual(rust_proposal, bytes(cassette['answer']))
        self.assertEqual(rust_judge, bytes(judge_cassette['answer']))


if __name__ == '__main__':
    unittest.main()
