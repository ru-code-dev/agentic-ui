"""A chat the server does not hold is rebuilt from the client's history (``conversation/resume.py``).

The client sends ``continued`` on a chat with earlier turns; a server that restarted (or forgot the chat) answers
409 ``unknown_chat``; the resend with ``history`` rebuilds the chat: the surface state (SV-C28) from the applied
replies, the earlier turns as the model's context, the last prompt for ``agent.retry``.
"""

import unittest

from agentic_ui_server.agent.manager import SessionManager
from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.conversation.resume import INTRO, MAX_REPLIES, TURNS, BadHistory, UnknownChat, rebuild
from agentic_ui_server.conversation.service import ChatService
from agentic_ui_server.validation import SurfaceState, validate_step

from ..support.http_client import call, stub_app, stub_settings
from ..support.stub_session import StubSession, example, reply

LOGIN, SIGNUP = example("01-client-card"), example("02-account-summary")
V = "v0.9"
TITLE_UPDATE = [
    {
        "version": V,
        "updateComponents": {
            "surfaceId": "client-card",
            "components": [{"id": "name", "component": "Title", "text": "Вход в систему", "size": "md"}],
        },
    }
]
DELETE_GHOST = [{"version": V, "deleteSurface": {"surfaceId": "ghost"}}]
TURN = {"request": {"kind": "prompt", "text": "Покажи форму входа"}, "text": "Готово: форма входа."}
ACTION_TURN = {
    "request": {"kind": "action", "surfaceId": "client-card", "event": {"name": "login.submit", "context": {"a": 1}}},
    "text": "Принято.",
}
HISTORY = {"replies": [LOGIN, TITLE_UPDATE], "turns": [TURN, ACTION_TURN]}


class RebuildTest(unittest.TestCase):
    def test_state_context_and_last_prompt_come_from_the_history(self) -> None:
        """The replies are merged in order into the state; the turns become the model's context (with the shown
        surfaces); the last prompt is the history's last user prompt."""
        rebuilt = rebuild(HISTORY, atomic_catalog())
        self.assertEqual(sorted(rebuilt.state.surfaces), ["client-card"])
        self.assertEqual(rebuilt.state.surfaces["client-card"].components["name"]["text"], "Вход в систему")
        self.assertEqual((rebuilt.last_prompt, rebuilt.skipped), ("Покажи форму входа", 0))
        self.assertIn(INTRO, rebuilt.context)
        self.assertIn(TURNS, rebuilt.context)
        self.assertIn("User: Покажи форму входа\nAssistant: Готово: форма входа.", rebuilt.context)
        self.assertIn('User (an action in the UI): {"action": {"surfaceId": "client-card", "event":', rebuilt.context)
        self.assertIn("The page already shows: 'client-card' (components:", rebuilt.context)

    def test_a_reply_updating_a_surface_the_rebuilt_state_lacks_is_skipped(self) -> None:
        """The client may trim its oldest replies: an update of a surface they created is left out, counted."""
        rebuilt = rebuild({"replies": [TITLE_UPDATE, SIGNUP], "turns": []}, atomic_catalog())
        self.assertEqual((sorted(rebuilt.state.surfaces), rebuilt.skipped), (["account-summary"], 1))
        self.assertEqual(rebuilt.last_prompt, None)
        self.assertTrue(rebuilt.context.startswith(INTRO))
        self.assertNotIn(TURNS, rebuilt.context)
        self.assertEqual(rebuild({"replies": [], "turns": []}, atomic_catalog()).context, "")

    def test_a_kept_reply_keeps_what_it_creates_when_it_also_names_a_surface_the_state_lacks(self) -> None:
        """[AR5-02] a reply that deletes an unknown surface (a no-op, as live) or updates a trimmed one, and creates
        another: only the updates of the unknown surface are left out; the created surface is rebuilt as the page
        holds it, so the next update of it is valid."""
        catalog = atomic_catalog()
        live = validate_step(SIGNUP, SurfaceState(), catalog).state
        title = {"id": "heading", "component": "Title", "text": "Новый заголовок"}
        follow_up = [{"version": V, "updateComponents": {"surfaceId": "account-summary", "components": [title]}}]
        for first, skipped in ((DELETE_GHOST + SIGNUP, 0), (TITLE_UPDATE + SIGNUP, 1)):
            with self.subTest(first=first[0]):
                rebuilt = rebuild({"replies": [first], "turns": []}, catalog)
                self.assertEqual((rebuilt.state.to_json(), rebuilt.skipped), (live.to_json(), skipped))
                self.assertIsNotNone(validate_step(follow_up, rebuilt.state, catalog).state)

    def test_bad_history_names_the_first_problem(self) -> None:
        """Shape, size and validity are checked like any input: the first problem is named."""
        catalog = atomic_catalog()
        bad_reply = [{"version": V, "createSurface": {"surfaceId": "x", "catalogId": "urn:nope"}}]
        cases = {
            "history must be an object": [],
            "history.replies and history.turns must be lists": {"replies": {}, "turns": []},
            f"at most {MAX_REPLIES} replies": {"replies": [LOGIN] * (MAX_REPLIES + 1), "turns": []},
            "history.replies[0] must be a non-empty list": {"replies": [[]], "turns": []},
            "history.replies[0] is not valid for catalog": {"replies": [bad_reply], "turns": []},
            "history.turns[0] must be {request: {kind, …}, text}": {"replies": [], "turns": [{"text": "x"}]},
            "history.turns[0].request must be": {"replies": [], "turns": [{"request": {"kind": "x"}, "text": ""}]},
            "history.turns[0] is longer than": {
                "replies": [],
                "turns": [{"request": {"kind": "prompt", "text": "x" * 20_001}, "text": ""}],
            },
        }
        for expected, history in cases.items():
            with self.subTest(expected=expected), self.assertRaises(BadHistory) as caught:
                rebuild(history, catalog)
            self.assertIn(expected, str(caught.exception))


class ResumedChatTest(unittest.IsolatedAsyncioTestCase):
    def service(self, steps: list) -> tuple[ChatService, StubSession]:
        settings = stub_settings(reply__ui="always")
        session = StubSession("c", steps)
        manager = SessionManager(settings, session_factory=lambda _c, _cat: session)
        self.addAsyncCleanup(manager.shutdown)
        return ChatService(settings, manager, atomic_catalog()), session

    async def test_a_continued_request_for_a_chat_not_held_is_unknown_until_it_brings_history(self) -> None:
        """``continued`` without history → UnknownChat for /prompt and /action; a chat the server holds is served."""
        service, _ = self.service([reply(LOGIN), reply(TITLE_UPDATE)])
        with self.assertRaises(UnknownChat):
            await service.prompt("c", "x", continued=True)
        with self.assertRaises(UnknownChat):
            await service.action("c", "client-card", {"name": "go"}, continued=True)
        self.assertEqual((await service.prompt("c", "login form")).status, "ok")
        self.assertEqual((await service.prompt("c", "title", continued=True)).status, "ok")

    async def test_the_rebuilt_chat_has_the_state_the_context_and_the_last_prompt(self) -> None:
        """The first turn after the rebuild carries the earlier conversation once; a reply updating a restored
        surface is valid on attempt 1; ``agent.retry`` re-sends the history's last prompt."""
        service, session = self.service([reply(TITLE_UPDATE), reply(TITLE_UPDATE), reply(TITLE_UPDATE)])
        outcome = await service.prompt("c", "Обнови заголовок", continued=True, history=HISTORY)
        self.assertEqual((outcome.status, outcome.attempts), ("ok", 1), outcome.errors)
        self.assertIn(INTRO, session.prompts[0])
        self.assertIn("User: Покажи форму входа", session.prompts[0])
        self.assertTrue(session.prompts[0].rstrip().endswith("Produce the UI now using reasonable assumptions."))
        self.assertIn("Now the new request:\nОбнови заголовок", session.prompts[0])
        await service.prompt("c", "Ещё раз", continued=True)
        self.assertNotIn(INTRO, session.prompts[1])
        other = {"replies": [SIGNUP], "turns": []}
        await service.prompt("c", "x", continued=True, history=other)  # held: the history is ignored
        self.assertNotIn(INTRO, session.prompts[2])
        self.assertEqual(sorted(service._chats["c"].surfaces.state.surfaces), ["client-card"])

    async def test_agent_retry_after_a_rebuild_re_sends_the_history_last_prompt(self) -> None:
        """The fallback button of a restored chat works: the last prompt is the history's."""
        service, session = self.service([reply(TITLE_UPDATE)])
        outcome = await service.action("c", "agent-fallback", {"name": "agent.retry"}, continued=True, history=HISTORY)
        self.assertEqual(outcome.status, "ok")
        self.assertIn("Now the new request:\nПокажи форму входа", session.prompts[0])


class ResumeHttpTest(unittest.TestCase):
    def test_409_unknown_chat_then_200_with_history_and_400_for_a_bad_one(self) -> None:
        """The HTTP codes of the contract: 409 ``unknown_chat`` (with contractVersion), 200 after the resend with
        history, 400 ``bad_history``."""
        app, sessions = stub_app(self, {"c": [reply(TITLE_UPDATE), reply(TITLE_UPDATE)]})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "x", "continued": True})
        self.assertEqual((status, body["error"]), (409, "unknown_chat"))
        self.assertIn("resend history", body["message"])
        self.assertIn("contractVersion", body)
        action = {"chatId": "c", "surfaceId": "s", "event": {"name": "go"}, "continued": True}
        status, body, _ = call(app.url, "/action", action)
        self.assertEqual((status, body["error"]), (409, "unknown_chat"))
        bad = {"replies": [[]], "turns": []}
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "x", "continued": True, "history": bad})
        self.assertEqual((status, body["error"]), (400, "bad_history"))
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "x", "continued": True, "history": HISTORY})
        self.assertEqual((status, body["status"], body["attempts"]), (200, "ok", 1), body)
        self.assertIn(INTRO, sessions["c"].prompts[0])
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "y", "continued": True})
        self.assertEqual((status, body["status"]), (200, "ok"))

    def test_continued_must_be_a_boolean_and_history_an_object(self) -> None:
        """The fields are checked like every other field (400 naming the field)."""
        app, _ = stub_app(self, {})
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "x", "continued": "yes"})
        self.assertEqual((status, body["message"]), (400, "field 'continued' must be a boolean"))
        status, body, _ = call(app.url, "/prompt", {"chatId": "c", "text": "x", "history": "no"})
        self.assertEqual((status, body["message"]), (400, "field 'history' must be a object"))


if __name__ == "__main__":
    unittest.main()
