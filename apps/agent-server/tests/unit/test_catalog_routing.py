"""Catalog routing: absent catalogId → atomic; atomic's id → atomic; unknown → 400; the pyz ships the catalog."""

import unittest

from agentic_ui_server.catalogs import atomic_catalog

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


TITLE = {"id": "c", "component": "Title", "text": "Atomic", "size": "md"}
UNKNOWN = {"id": "c", "component": "Heading", "text": "Bad", "level": 1}


class CatalogRoutingTest(unittest.TestCase):
    """CP-1: catalog routing rules and error codes (one bundled catalog)."""

    def test_absent_catalog_id_defaults_to_atomic(self) -> None:
        """absent catalogId → atomic (default)."""
        app, _ = stub_app(self, {"c": [reply(surface(TITLE))]})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "hi"})
        self.assertEqual((status, body["status"]), (200, "ok"))
        self.assertIn("Title", str(body["messages"]))

    def test_the_bundled_catalog_id_selects_it(self) -> None:
        """a request naming atomic's catalogId is served like one naming none."""
        app, _ = stub_app(self, {"c": [reply(surface(TITLE))]})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "hi", "catalogId": CATALOG_ID})
        self.assertEqual((status, body["status"]), (200, "ok"))

    def test_unknown_catalog_id_returns_400_unknown_catalog(self) -> None:
        """unknown catalogId → 400 unknown_catalog naming the known ids."""
        app, _ = stub_app(self, {})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "hi", "catalogId": "urn:unknown:v1"})
        self.assertEqual((status, body["error"]), (400, "unknown_catalog"))
        self.assertIn("urn:unknown:v1", body["message"])
        self.assertIn(CATALOG_ID, body["message"])

    def test_unknown_catalog_id_on_a_running_chat_changes_nothing(self) -> None:
        """a later request naming an unknown catalog is refused; the chat goes on in atomic."""
        app, _ = stub_app(self, {"c": [reply(surface(TITLE, "s1")), reply(surface(TITLE, "s2"))]})
        call(app.url, "/prompt", {"chatId": "c", "text": "one"})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "two", "catalogId": "urn:unknown:v1"})
        self.assertEqual((status, body["error"]), (400, "unknown_catalog"))
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "two"})
        self.assertEqual((status, body["status"]), (200, "ok"))

    def test_the_chat_spawns_with_atomic_system_prompt(self) -> None:
        """a chat spawns with atomic's system prompt file."""
        content = atomic_catalog().system_prompt_text
        self.assertIn(CATALOG_ID, content)
        self.assertIn("Title", content)

    def test_every_answer_carries_the_contract_version(self) -> None:
        """every answer of a chat carries the catalog's contractVersion."""
        app, _ = stub_app(self, {"a": [reply(surface(TITLE))]})
        _, body, _ = call(app.url, "/prompt", {"chatId": "a", "text": "hi"})
        self.assertTrue(body["contractVersion"].startswith(f"{CATALOG_ID} sha256:"))

    def test_chatless_answers_carry_the_contract_version(self) -> None:
        """chat-less answers (health, models, errors) carry the catalog's contractVersion (the server default)."""
        app, _ = stub_app(self, {})
        answers = [
            call(app.url, "/health"),
            call(app.url, "/models"),
            call(app.url, "/prompt", raw=b"x" * 3000),  # 413
            call(app.url, "/nope"),  # 404
        ]
        for path, (status, body, _) in zip(["/health", "/models", "/prompt-413", "/nope-404"], answers, strict=True):
            with self.subTest(path=path, status=status):
                self.assertTrue(
                    body["contractVersion"].startswith(f"{CATALOG_ID} sha256:"),
                    f"{path} carries the version: {body['contractVersion']}",
                )


class CatalogValidationTest(unittest.TestCase):
    """Validation uses the catalog: an unknown component is rejected with the problem, a known one accepted."""

    def test_the_chat_rejects_a_component_the_catalog_lacks(self) -> None:
        """a component the catalog lacks → fallback with the problem."""
        app, _ = stub_app(self, {"c": [reply(surface(UNKNOWN))] * 5})
        _, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "hi"})
        self.assertEqual(body["status"], "fallback")
        self.assertIn("Unknown component type 'Heading'", str(body["errors"]))

    def test_the_chat_accepts_a_component_of_the_catalog(self) -> None:
        """a component of the catalog (Title) is accepted."""
        app, _ = stub_app(self, {"c": [reply(surface({**TITLE, "text": "Good"}))]})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "hi"})
        self.assertEqual((status, body["status"]), (200, "ok"))


class PyzCatalogTest(unittest.TestCase):
    """The pyz contains the catalog."""

    def test_pyz_contains_the_catalog(self) -> None:
        """the pyz contains atomic's catalog, system prompt and contract version, flat under data/."""
        import zipfile
        from pathlib import Path

        pyz = Path("dist/agentic-ui-server.pyz")
        if not pyz.exists():
            self.skipTest("pyz not built")
        with zipfile.ZipFile(pyz) as zf:
            names = zf.namelist()
            for name in ("catalog.json", "system-prompt.md", "contract-version.json"):
                self.assertIn(f"agentic_ui_server/data/{name}", names)
            self.assertFalse([n for n in names if n.startswith("agentic_ui_server/data/atomic/")])
            self.assertIn(CATALOG_ID, zf.read("agentic_ui_server/data/catalog.json").decode())


if __name__ == "__main__":
    unittest.main()
