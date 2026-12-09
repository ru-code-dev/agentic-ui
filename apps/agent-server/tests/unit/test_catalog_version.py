"""The answer's contractVersion before a chat has a catalog: the catalog the request names, else the default."""

import unittest

from ..support.http_client import call, stub_app
from ..support.stub_session import example, reply

ATOMIC = "urn:atomic-a2ui:v1"


class RequestedCatalogVersionTest(unittest.TestCase):
    def test_a_chat_without_catalog_answers_with_the_requested_catalogs_version(self) -> None:
        """before a chat has a catalog, its /models, /model, /progress and /cancel answers carry the version of the
        catalogId they name (an unknown id falls back to the default's); the chat's own catalog wins."""
        app, _ = stub_app(self, {"own": [reply(example())]})
        named = {"catalogId": ATOMIC}
        answers = {
            "/models": call(app.url, f"/models?chatId=fresh&catalogId={ATOMIC}"),
            "/models chat-less": call(app.url, f"/models?catalogId={ATOMIC}"),
            "/progress": call(app.url, f"/progress?chatId=fresh&catalogId={ATOMIC}"),
            "/cancel": call(app.url, "/cancel", {"chatId": "fresh", **named}),
            "/model": call(app.url, "/model", {"chatId": "fresh", "model": "", **named}),
        }
        for name, (_, body, _) in answers.items():
            with self.subTest(name):
                self.assertTrue(body["contractVersion"].startswith(f"{ATOMIC} sha256:"), body)
        _, unknown, _ = call(app.url, "/models?chatId=fresh&catalogId=urn:nope")
        self.assertTrue(unknown["contractVersion"].startswith(f"{ATOMIC} sha256:"))
        call(app.url, "/prompt", {"chatId": "own", "text": "hi", **named})
        _, own, _ = call(app.url, f"/models?chatId=own&catalogId={ATOMIC}")
        self.assertTrue(own["contractVersion"].startswith(f"{ATOMIC} sha256:"))


if __name__ == "__main__":
    unittest.main()
