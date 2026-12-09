"""SV-C28 in the chat service: every reply is checked merged into what the chat already shows (A4-09, A4-25).

Reviewer reproduction (A4-09, attack/server/test_patch_validation.py): an action reply patching the shown
surface with a dangling child passed as ``ok`` on attempt 1; the page then rejected the surface.
"""

import unittest

from agentic_ui_server.agent.manager import SessionManager
from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.conversation.fallback import SURFACE_ID as FALLBACK_SID
from agentic_ui_server.conversation.fallback import fallback_payload
from agentic_ui_server.conversation.service import ChatService
from agentic_ui_server.validation import SurfaceState, validate_step

from ..support.http_client import stub_settings
from ..support.stub_session import StubSession, example, reply

BASE = example("01-client-card")
SID = BASE[0]["createSurface"]["surfaceId"]
V = "v0.9"


def patch(*components: dict, sid: str = SID) -> list:
    return [{"version": V, "updateComponents": {"surfaceId": sid, "components": list(components)}}]


FORM = example("04-support-form")
FORM_SID = FORM[0]["createSurface"]["surfaceId"]
DANGLING = patch({"id": "root", "component": "Flex", "children": ["notice"]})
GOOD = patch({"id": "name", "component": "Title", "text": "Добро пожаловать"})
GOOD_FORM = patch({"id": "heading", "component": "Title", "text": "Новое"}, sid=FORM_SID)
SUBMIT = {"name": "call", "context": {}}


class ChatStateTest(unittest.IsolatedAsyncioTestCase):
    def service(self, steps: list) -> tuple[ChatService, StubSession, SessionManager]:
        settings = stub_settings()
        session = StubSession("c", steps)
        manager = SessionManager(settings, session_factory=lambda _c, _cat: session)
        self.addAsyncCleanup(manager.shutdown)
        return ChatService(settings, manager, atomic_catalog()), session, manager

    async def test_action_patch_is_checked_against_the_shown_surface(self) -> None:
        """[SV-C28, A4-09] a patch whose root names a child nobody defines is invalid against the shown surface: it
        goes through the repair loop with the exact error and what the page shows; the repaired patch is ok."""
        service, session, _ = self.service([reply(BASE), reply(DANGLING), reply(GOOD)])
        self.assertEqual((await service.prompt("c", "client card")).status, "ok")
        out = await service.action("c", SID, SUBMIT, {})
        self.assertEqual((out.status, out.attempts), ("ok", 2))
        self.assertIn("references non-existent component 'notice'", session.prompts[2])
        self.assertIn(f"The page already shows: '{SID}' (components: root,", session.prompts[2])

    async def test_update_of_a_surface_the_chat_lacks_is_repaired(self) -> None:
        """[SV-C28, A4-25] an update of a surfaceId the chat never showed is invalid (the renderer would throw
        "Surface not found" and drop the rest of the reply)."""
        service, session, _ = self.service(
            [reply(BASE), reply(patch(*GOOD[0]["updateComponents"]["components"], sid="nope")), reply(GOOD)]
        )
        await service.prompt("c", "client card")
        out = await service.action("c", SID, SUBMIT, {})
        self.assertEqual((out.status, out.attempts), ("ok", 2))
        self.assertIn("Surface not found for message: nope", session.prompts[2])

    async def test_first_reply_may_not_update_an_unknown_surface(self) -> None:
        """[SV-C28] a new chat shows nothing: a reply that only patches is invalid (in a fresh chat too)."""
        service, session, _ = self.service([reply(GOOD), reply(BASE)])
        out = await service.prompt("c", "x")
        self.assertEqual((out.status, out.attempts), ("ok", 2))
        self.assertIn(f"Surface not found for message: {SID}", session.prompts[1])

    async def test_state_changes_only_after_a_valid_reply(self) -> None:
        """[SV-C28] a fallback adds only its own surface to the chat's state: the next patch is checked against the
        last valid UI (the login form), not against the rejected reply."""
        service, _, _ = self.service([reply(BASE), *[reply(DANGLING)] * 4, reply(GOOD)])
        await service.prompt("c", "client card")
        self.assertEqual((await service.action("c", SID, SUBMIT, {})).status, "fallback")
        self.assertEqual((await service.prompt("c", "rename the title")).status, "ok")
        self.assertEqual(
            service._chats["c"].surfaces.state.surfaces[SID].components["name"]["text"], "Добро пожаловать"
        )

    async def test_the_action_data_model_replaces_the_servers_copy(self) -> None:
        """[SV-C28, A4-26] the page's data is what a reply is checked against: the action sends /status as an
        object, so a reply keeping the caption bound to it is invalid (bound-value rule)."""
        service, session, _ = self.service([reply(FORM), reply(GOOD_FORM), reply(GOOD_FORM)])
        await service.prompt("c", "support form")
        await service.action("c", FORM_SID, SUBMIT, {"status": {"nested": 1}})
        self.assertIn("binds 'text' to '/status', which holds an object", session.prompts[2])

    async def test_a_forgotten_chat_forgets_its_surfaces(self) -> None:
        """[SV-C28] the reaper forgets a chat's surfaces with it: a patch after that is an unknown surface."""
        service, session, _ = self.service([reply(BASE), reply(GOOD), reply(BASE)])
        await service.prompt("c", "client card")
        service._forget(0.0, ["c"])
        out = await service.prompt("c", "rename the title")
        self.assertEqual(out.attempts, 2)
        self.assertIn("Surface not found for message", session.prompts[2])

    async def test_the_next_ok_reply_takes_the_fallback_surface_off_the_page(self) -> None:
        """[FX-02, SV-C28] the fallback the page shows is in the chat's state; the next ok reply with UI is checked
        without it, starts with its deleteSurface, and leaves the state without it (the page and the server agree)."""
        service, session, _ = self.service([reply(BASE), *[reply(DANGLING)] * 4, reply(GOOD)])
        await service.prompt("c", "client card")
        self.assertEqual((await service.action("c", SID, SUBMIT, {})).status, "fallback")
        self.assertIn(FALLBACK_SID, service._chats["c"].surfaces.state.surfaces)
        out = await service.prompt("c", "rename the title")
        self.assertEqual(out.status, "ok")
        self.assertEqual(out.messages[0], {"version": V, "deleteSurface": {"surfaceId": FALLBACK_SID}})
        self.assertEqual(out.messages[1:], GOOD)
        self.assertNotIn(FALLBACK_SID, service._chats["c"].surfaces.state.surfaces)
        self.assertNotIn(FALLBACK_SID, session.prompts[-1])

    async def test_a_text_only_ok_after_a_fallback_takes_the_card_off_too_in_auto_mode(self) -> None:
        """[FX-02, SV-C27, SV-C28] reply.ui = auto: the next ok answer, text only, still deletes the fallback surface
        (its messages are that one delete) and the state loses it; later text-only answers change nothing."""
        steps = [reply(BASE), *[reply(DANGLING)] * 4, "Готово, без интерфейса.", "И ещё слово."]
        settings = stub_settings(reply__ui="auto")
        manager = SessionManager(settings, session_factory=lambda _c, _cat: StubSession("c", steps))
        self.addAsyncCleanup(manager.shutdown)
        service = ChatService(settings, manager, atomic_catalog())
        await service.prompt("c", "client card")
        self.assertEqual((await service.action("c", SID, SUBMIT, {})).status, "fallback")
        self.assertIn(FALLBACK_SID, service._chats["c"].surfaces.state.surfaces)
        out = await service.prompt("c", "спасибо")
        self.assertEqual((out.status, out.text), ("ok", "Готово, без интерфейса."))
        self.assertEqual(out.messages, [{"version": V, "deleteSurface": {"surfaceId": FALLBACK_SID}}])
        self.assertRegex(out.turn_id or "", r"^[0-9a-f]{16}$")
        self.assertEqual(sorted(service._chats["c"].surfaces.state.surfaces), [SID])
        later = await service.prompt("c", "и ещё")
        self.assertEqual((later.messages, later.turn_id), ([], None))

    async def test_a_second_fallback_keeps_one_fallback_surface_and_the_next_ok_removes_it(self) -> None:
        """[FX-02, SV-C28, SV-C9] «Повторить» that fails again replaces the card (the state holds it once); the ok
        after it deletes it."""
        service, _, _ = self.service([reply(BASE), *[reply(DANGLING)] * 8, reply(GOOD)])
        await service.prompt("c", "client card")
        for _ in range(2):
            self.assertEqual((await service.action("c", SID, SUBMIT, {})).status, "fallback")
        surfaces = service._chats["c"].surfaces.state.surfaces
        self.assertEqual(sorted(surfaces), sorted([SID, FALLBACK_SID]))
        out = await service.prompt("c", "rename the title")
        self.assertEqual(out.messages[0]["deleteSurface"]["surfaceId"], FALLBACK_SID)
        self.assertEqual(sorted(service._chats["c"].surfaces.state.surfaces), [SID])

    async def test_a_chat_rebuilt_from_a_history_that_shows_the_fallback_removes_it_too(self) -> None:
        """[FX-02, SV-C28] the client's applied replies include the fallback it shows: the rebuilt chat holds it,
        and the model is not told it is a surface of the page."""
        service, session, _ = self.service([reply(GOOD)])
        history = {"replies": [BASE, fallback_payload(atomic_catalog())], "turns": []}
        out = await service.prompt("r", "rename the title", continued=True, history=history)
        self.assertEqual(out.status, "ok")
        self.assertEqual(out.messages[0]["deleteSurface"]["surfaceId"], FALLBACK_SID)
        self.assertNotIn(FALLBACK_SID, session.prompts[0])
        self.assertNotIn(FALLBACK_SID, service._chats["r"].surfaces.state.surfaces)

    def test_a_second_fallback_in_a_chat_is_valid(self) -> None:
        """[SV-C28, SV-C9] the fallback deletes its surface first, so it is valid in a chat already showing it."""
        catalog = atomic_catalog()
        first = validate_step(fallback_payload(catalog), SurfaceState(), catalog)
        self.assertEqual(first.issues, [])
        self.assertEqual(validate_step(fallback_payload(catalog), first.state, catalog).issues, [])


if __name__ == "__main__":
    unittest.main()
