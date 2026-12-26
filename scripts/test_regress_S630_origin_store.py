"""The S630 old-store fixture removes its sibling checkout even on early failure."""
import unittest
from unittest.mock import patch

import regress_S630_origin_store as regression


class OldStoreCleanup(unittest.TestCase):
    def test_failure_before_preview_removes_worktree_and_folder(self):
        before = regression.command('git', 'worktree', 'list', '--porcelain')
        with patch.object(regression, 'start', side_effect=RuntimeError('preview failed')):
            with self.assertRaisesRegex(RuntimeError, 'preview failed'):
                regression.main()
        self.assertEqual(regression.command('git', 'worktree', 'list', '--porcelain'), before)
        self.assertEqual(list(regression.ROOT.parent.glob('.s630-origin-*-checkout')), [])
        self.assertEqual(list(regression.ROOT.parent.glob('.s630-origin-*')), [])
