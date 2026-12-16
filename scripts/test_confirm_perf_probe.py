"""The performance probe keeps its own failure when preview cleanup fails (TECHNICAL 4, #196 P2.5)."""
import subprocess
import unittest
from unittest import mock

import confirm_perf_probe


class ProbeCleanup(unittest.TestCase):
    def _fails_with(self, stop_error):
        startup = RuntimeError('serve failed')
        with mock.patch.object(confirm_perf_probe, 'serve', side_effect=startup), \
                mock.patch.object(confirm_perf_probe, 'stop', side_effect=stop_error) as stop, \
                mock.patch('sys.stderr'):
            with self.assertRaises(RuntimeError) as raised:
                confirm_perf_probe.main()
        self.assertIs(raised.exception, startup)
        stop.assert_called_once_with()

    def test_regress_s567_missing_executable_keeps_original_failure(self):
        self._fails_with(FileNotFoundError(2, 'No such file', 'watane-dev'))

    def test_failed_stop_command_keeps_original_failure(self):
        self._fails_with(subprocess.CalledProcessError(1, ['watane-dev', 'serve', '--stop']))


if __name__ == '__main__':
    unittest.main()
