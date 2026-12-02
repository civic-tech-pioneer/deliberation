"""Focused C4 lookup checks, owned by design/TECHNICAL.md section 5."""
import unittest

from c4_contracts import require_one


class ContractLookups(unittest.TestCase):
    def test_ac1_missing_or_duplicate_ids_fail_with_context(self):
        for rows in ([], [{'id': 'q'}, {'id': 'q'}]):
            with self.assertRaisesRegex(AssertionError, 'question id'):
                require_one(rows, lambda row: row['id'] == 'q', 'question id')

    def test_ac2_identity_is_exact(self):
        rows = [{'identity': 'remote/deliberation'}, {'identity': 'local/deliberation'}]
        row = require_one(rows, lambda item: item['identity'] == 'local/deliberation', 'identity')
        self.assertEqual(row['identity'], 'local/deliberation')
