"""The preview registers the agent mock once per mod, under one slug and folder (design/TECHNICAL.md section 5)."""
import unittest

from preview import MOCK, PROVIDERS, ROOT, registrations


class PreviewProviders(unittest.TestCase):
    def test_regress_s331_mock_registered_once_per_mod(self):
        found = registrations()
        self.assertEqual(sorted((mod.name, slug) for mod, slug, _ in found),
                         [('attitudes', 'agent'), (ROOT.name, 'agent')])
        self.assertEqual({folder for _, _, folder in found}, {MOCK})

    def test_a_second_slug_for_the_mock_is_seen(self):
        twice = {**PROVIDERS, ROOT: {**PROVIDERS[ROOT], 'mock': MOCK}}
        self.assertEqual(len([row for row in registrations(twice) if row[0] == ROOT]), 2)


if __name__ == '__main__':
    unittest.main()
