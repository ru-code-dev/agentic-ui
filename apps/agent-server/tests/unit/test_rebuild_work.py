"""Rebuilding a chat from ``history`` is bounded work that never stalls the agent loop (``conversation/resume.py``).

A client reaching /prompt or /action can send any history (public input): the rebuild runs off the event loop so
other chats keep being served, and it has a work budget so one request cannot burn minutes of CPU.
"""

import asyncio
import time
import unittest
from unittest import mock

from agentic_ui_server.agent.manager import SessionManager
from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.conversation import resume
from agentic_ui_server.conversation import service as service_module
from agentic_ui_server.conversation.resume import REBUILD_BUDGET_S, BadHistory, rebuild
from agentic_ui_server.conversation.service import ChatService

from ..support.http_client import call, stub_app, stub_settings
from ..support.stub_session import StubSession, reply

V, CATALOG = "v0.9", "urn:atomic-a2ui:v1"


def card(surface_id: str, text: str = "hello") -> list:
    return [
        {"version": V, "createSurface": {"surfaceId": surface_id, "catalogId": CATALOG}},
        {
            "version": V,
            "updateComponents": {
                "surfaceId": surface_id,
                "components": [{"id": "root", "component": "Text", "text": text}],
            },
        },
    ]


def renewed(surface_id: str) -> list:
    """A reply valid in any chat state: the surface is deleted, then created again."""
    return [{"version": V, "deleteSurface": {"surfaceId": surface_id}}, *card(surface_id)]


TURN = {"request": {"kind": "prompt", "text": "x"}, "text": ""}
HISTORY = {"replies": [card("shown")], "turns": [TURN]}


class RebuildBudgetTest(unittest.TestCase):
    def test_a_rebuild_past_its_budget_is_a_bad_history_naming_the_reply(self) -> None:
        """The clock is read before every reply and message: the first two run, the third is refused."""
        replies = [card("a"), card("b"), card("c")]
        clock = [0.0] * 7 + [REBUILD_BUDGET_S + 1]  # start, then per reply its check and one per message
        with mock.patch.object(resume, "monotonic", side_effect=clock), self.assertRaises(BadHistory) as caught:
            rebuild({"replies": replies, "turns": []}, atomic_catalog())
        self.assertIn("history.replies[2]", str(caught.exception))
        self.assertIn("more than 5 s", str(caught.exception))

    def test_a_legitimate_history_at_the_reply_cap_stays_within_the_budget(self) -> None:
        """500 replies (every surface renewed) rebuild in the real clock well inside the budget."""
        replies = [renewed("shown") if i else card("shown") for i in range(resume.MAX_REPLIES)]
        started = time.monotonic()
        rebuilt = rebuild({"replies": replies, "turns": [TURN]}, atomic_catalog())
        self.assertEqual(sorted(rebuilt.state.surfaces), ["shown"])
        self.assertLess(time.monotonic() - started, REBUILD_BUDGET_S)

    def test_over_http_a_history_past_the_budget_is_a_400_and_leaves_no_chat(self) -> None:
        app, _ = stub_app(self, {"c": [reply(renewed("shown"))]})
        body = {"chatId": "c", "text": "x", "continued": True, "history": HISTORY, "catalogId": CATALOG}
        with mock.patch.object(resume, "REBUILD_BUDGET_S", -1.0):
            status, answer, _ = call(app.url, "/prompt", body)
        self.assertEqual((status, answer["error"]), (400, "bad_history"))
        status, answer, _ = call(
            app.url, "/prompt", {"chatId": "c", "text": "x", "continued": True, "catalogId": CATALOG}
        )
        self.assertEqual((status, answer["error"]), (409, "unknown_chat"))
        status, answer, _ = call(app.url, "/prompt", body)
        self.assertEqual((status, answer["status"]), (200, "ok"))


class OneHugeReplyTest(unittest.TestCase):
    def test_one_reply_past_the_budget_is_stopped_inside_the_reply(self) -> None:
        """One reply of thousands of updateComponents messages is cut at the budget, not run to its end."""
        n = 3000
        children = [{"id": "root", "component": "Flex", "children": [f"c{i}" for i in range(n)]}]
        reply_messages = [
            {"version": V, "createSurface": {"surfaceId": "s", "catalogId": CATALOG}},
            {"version": V, "updateComponents": {"surfaceId": "s", "components": children}},
            *(
                {
                    "version": V,
                    "updateComponents": {
                        "surfaceId": "s",
                        "components": [{"id": f"c{i}", "component": "Text", "text": "x"}],
                    },
                }
                for i in range(n)
            ),
        ]
        started = time.monotonic()
        with mock.patch.object(resume, "REBUILD_BUDGET_S", 0.3), self.assertRaises(BadHistory) as caught:
            rebuild({"replies": [reply_messages], "turns": []}, atomic_catalog())
        self.assertLess(time.monotonic() - started, 1.5)
        self.assertIn("history.replies[0]", str(caught.exception))
        self.assertIn("more than 0.3 s", str(caught.exception))


class RebuildOffLoopTest(unittest.IsolatedAsyncioTestCase):
    def service(self, steps: list) -> ChatService:
        settings = stub_settings()
        session = StubSession("c", steps)
        manager = SessionManager(settings, session_factory=lambda _c, _cat: session)
        self.addAsyncCleanup(manager.shutdown)
        return ChatService(settings, manager, atomic_catalog())

    async def test_a_slow_rebuild_leaves_the_loop_responsive(self) -> None:
        """While one request rebuilds its chat (0.5 s of CPU here), the loop keeps serving others."""
        service = self.service([reply(renewed("shown"))])
        real = service_module.rebuild

        def slow(*args):
            time.sleep(0.5)
            return real(*args)

        gaps: list[float] = []

        async def ticker() -> None:
            last = time.monotonic()
            for _ in range(40):
                await asyncio.sleep(0.01)
                now = time.monotonic()
                gaps.append(now - last)
                last = now

        with mock.patch.object(service_module, "rebuild", slow):
            tick = asyncio.create_task(ticker())
            await asyncio.sleep(0)
            outcome = await service.prompt("c", "x", continued=True, history=HISTORY)
            await tick
        self.assertEqual(outcome.status, "ok")
        self.assertLess(max(gaps), 0.2, f"the loop stalled {max(gaps):.2f}s during the rebuild")

    async def test_a_chat_made_while_its_history_rebuilt_is_kept_not_overwritten(self) -> None:
        """Two requests resend the history of one chat: the first to finish rebuilding makes the chat and its turn
        changes the state; the second one, still rebuilding, then joins that chat instead of resetting it."""
        service = self.service([reply(renewed("first")), reply(renewed("second"))])
        real = service_module.rebuild
        calls = iter([0.2, 0.5])

        def staggered(*args):
            time.sleep(next(calls))
            return real(*args)

        with mock.patch.object(service_module, "rebuild", staggered):
            first = asyncio.create_task(service.prompt("c", "one", continued=True, history=HISTORY))
            await asyncio.sleep(0)
            second = asyncio.create_task(service.prompt("c", "two", continued=True, history=HISTORY))
            outcomes = await asyncio.gather(first, second)
        self.assertEqual([o.status for o in outcomes], ["ok", "ok"])
        self.assertEqual(sorted(service._chats["c"].surfaces.state.surfaces), ["first", "second", "shown"])


if __name__ == "__main__":
    unittest.main()
