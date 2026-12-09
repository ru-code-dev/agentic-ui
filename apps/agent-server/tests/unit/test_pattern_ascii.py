"""A catalog ``pattern`` is matched as JavaScript matches it: ``\\d`` is ASCII-only (Python's matches every Unicode
digit), so the server rejects what atomic's zod regex rejects — a width of Arabic-Indic or full-width digits."""

import unittest

from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.validation import validate_payload

CATALOG_ID = "urn:atomic-a2ui:v1"


def surface(width: str) -> list:
    return [
        {"version": "v0.9", "createSurface": {"surfaceId": "s", "catalogId": CATALOG_ID}},
        {
            "version": "v0.9",
            "updateComponents": {
                "surfaceId": "s",
                "components": [
                    {"id": "root", "component": "Flex", "w": width, "children": ["t"]},
                    {"id": "t", "component": "Text", "text": "a"},
                ],
            },
        },
    ]


class PatternAsciiTest(unittest.TestCase):
    def test_backslash_d_matches_ascii_digits_only(self) -> None:
        """``240px`` passes; ``٢٤٠px`` and ``２４０px`` fail the ``^\\d+px$`` pattern as they do in atomic."""
        self.assertEqual(validate_payload(surface("240px"), atomic_catalog()), [])
        for width in ("٢٤٠px", "２４０px", "240px\n"):
            self.assertNotEqual(validate_payload(surface(width), atomic_catalog()), [], width)


if __name__ == "__main__":
    unittest.main()
