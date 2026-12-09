"""Atomic declares no theme properties: a reply that adds some is repaired like any other invalid reply."""

import unittest

from ..support.http_client import call, stub_app
from ..support.stub_session import reply

CAT = "urn:atomic-a2ui:v1"


def surface(create: dict) -> list:
    return [
        {"version": "v0.9", "createSurface": create},
        {
            "version": "v0.9",
            "updateComponents": {
                "surfaceId": "s",
                "components": [{"id": "root", "component": "Text", "text": "Hello"}],
            },
        },
    ]


class AtomicThemeTest(unittest.TestCase):
    def test_a_reply_with_theme_properties_is_repaired_not_a_500(self) -> None:
        """a theme with properties is a validation error: the repair prompt names it, the next reply is accepted."""
        themed = reply(surface({"surfaceId": "s", "catalogId": CAT, "theme": {"primaryColor": "#ff0000"}}))
        plain = reply(surface({"surfaceId": "s", "catalogId": CAT}))
        app, sessions = stub_app(self, {"c": [themed, plain]})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "hi"})
        self.assertEqual((status, body["status"]), (200, "ok"))
        self.assertEqual(len(sessions["c"].prompts), 2)
        self.assertIn("primaryColor", sessions["c"].prompts[1])

    def test_an_empty_theme_is_accepted(self) -> None:
        """an empty theme object passes validation on the first reply."""
        themed = reply(surface({"surfaceId": "s", "catalogId": CAT, "theme": {}}))
        app, sessions = stub_app(self, {"c": [themed]})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "hi"})
        self.assertEqual((status, body["status"], len(sessions["c"].prompts)), (200, "ok", 1))


if __name__ == "__main__":
    unittest.main()
