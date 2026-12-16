"""Focused C4 lookup checks, owned by design/TECHNICAL.md section 5."""
import unittest
from unittest.mock import patch

from c4_contracts import deliberation_access, require_one, refused_demo_after_settled, wait_for_round_commit


class ContractLookups(unittest.TestCase):
    def test_ac1_all_prior_rounds_settle_before_first_preview(self):
        plans = [{'now': 'first-round'}, {'now': None}, {'now': 'second-round'}, {'now': None}]
        with patch('c4_contracts.page', side_effect=lambda *args: plans.pop(0)) as read, \
             patch('c4_contracts.time.sleep'):
            wait_for_round_commit(1, 'live', 'first')
            wait_for_round_commit(1, 'live', 'second')
        self.assertEqual([call.args[3]['question'] for call in read.call_args_list],
                         ['first', 'first', 'second', 'second'])

    def test_ac1_waits_for_round_commit_before_refused_demo(self):
        plans = [{'now': 'round-1'}, {'now': None}]
        with patch('c4_contracts.page', side_effect=lambda *args: plans.pop(0)) as read, \
             patch('c4_contracts.page_error', return_value='role_disabled') as refuse, \
             patch('c4_contracts.time.sleep'):
            refused_demo_after_settled(1, 'settling', 'question', 'preview')
        self.assertEqual(read.call_count, 2)
        refuse.assert_called_once_with(1, 'deliberation', 'api.run-demo', {'space': 'preview'})

    def test_ac2_unexpected_demo_failure_still_fails(self):
        with patch('c4_contracts.page', return_value={'now': None}), \
             patch('c4_contracts.page_error', return_value='other_failure'):
            with self.assertRaises(AssertionError):
                refused_demo_after_settled(1, 'settling', 'question', 'preview')

    def test_ac1_missing_or_duplicate_ids_fail_with_context(self):
        for rows in ([], [{'id': 'q'}, {'id': 'q'}]):
            with self.assertRaisesRegex(AssertionError, 'question id'):
                require_one(rows, lambda row: row['id'] == 'q', 'question id')

    def test_ac2_identity_is_exact(self):
        rows = [{'identity': 'remote/deliberation'}, {'identity': 'local/deliberation'}]
        row = deliberation_access(rows)
        self.assertEqual(row['identity'], 'local/deliberation')
        with self.assertRaisesRegex(AssertionError, 'deliberation identity'):
            deliberation_access([{'identity': 'remote/deliberation'}])
