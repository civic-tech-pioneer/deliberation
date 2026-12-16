"""Pin the accepted host trap without admitting a raw open conflict (TECHNICAL 4, R1.a)."""
import json
import unittest

from regress_S563_open_never_raw_409 import accepted_host_trap


class AcceptedHostTrap(unittest.TestCase):
    def test_only_the_documented_422_trap_is_accepted(self):
        trap = json.dumps({'error': {'code': 'trap', 'message': 'the mod instance ended before its call returned'}})
        self.assertTrue(accepted_host_trap(422, trap))
        self.assertFalse(accepted_host_trap(409, trap))
        self.assertFalse(accepted_host_trap(422, json.dumps({'error': {'code': 'conflict', 'message': 'state conflict'}})))
        self.assertFalse(accepted_host_trap(422, json.dumps({'error': {'code': 'trap', 'message': 'another trap'}})))
        self.assertFalse(accepted_host_trap(422, 'not json'))
