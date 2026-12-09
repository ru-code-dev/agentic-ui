"""P3: catalog wiring — validation, fallback and action routing use the chat's catalog."""

import unittest

from ..support.http_client import call, stub_app
from ..support.stub_session import reply

CATALOG_ID = "urn:atomic-a2ui:v1"


def surface(component: dict, surface_id: str = "s") -> list:
    return [
        {"version": "v0.9", "createSurface": {"surfaceId": surface_id, "catalogId": CATALOG_ID}},
        {
            "version": "v0.9",
            "updateComponents": {
                "surfaceId": surface_id,
                "components": [
                    {"id": "root", "component": "Flex", "direction": "column", "children": ["c"]},
                    component,
                ],
            },
        },
    ]


BAD = {"id": "c", "component": "Heading", "text": "Bad", "level": 1}
GOOD = {"id": "c", "component": "Title", "text": "Hi", "size": "md"}


class CatalogPerChatTest(unittest.TestCase):
    """P3: the chat's catalog wiring (named by the request or the default)."""

    def test_a_chat_naming_the_catalog_validates_with_it(self) -> None:
        """P3: a chat that names the catalog validates with it: a component it lacks is rejected."""
        app, _ = stub_app(self, {"chat": [reply(surface(BAD))] * 5})
        _, body, _ = call(app.url, "/prompt", {"chatId": "chat", "text": "hi", "catalogId": CATALOG_ID})
        self.assertEqual(body["status"], "fallback")
        self.assertIn("Unknown component type 'Heading'", str(body["errors"]))

    def test_the_fallback_surface_is_the_catalogs(self) -> None:
        """P3/S5: the chat's fallback surface is built from the catalog's components."""
        app, _ = stub_app(self, {"chat": [reply(surface(BAD))] * 5})
        _, body, _ = call(app.url, "/prompt", {"chatId": "chat", "text": "hi", "catalogId": CATALOG_ID})
        self.assertEqual(body["status"], "fallback")
        self.assertIn("Title", str(body["messages"]))
        self.assertNotIn("Heading", str(body["messages"]))

    def test_an_action_validates_with_the_chats_catalog(self) -> None:
        """P3/S12: an action on a chat validates with the catalog: a component it lacks is rejected."""
        app, _ = stub_app(self, {"act": [reply(surface(GOOD)), *[reply(surface(BAD, "s2"))] * 5]})
        call(app.url, "/prompt", {"chatId": "act", "text": "start", "catalogId": CATALOG_ID})
        _, body, _ = call(
            app.url,
            "/action",
            {"chatId": "act", "surfaceId": "s", "event": {"name": "click", "context": {}}, "catalogId": CATALOG_ID},
        )
        self.assertEqual(body["status"], "fallback")
        self.assertIn("Unknown component type 'Heading'", str(body["errors"]))


if __name__ == "__main__":
    unittest.main()
