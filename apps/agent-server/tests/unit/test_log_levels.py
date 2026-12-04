"""Log levels of two normal events (O-4): a history rebuilt after ``unknown_chat`` is INFO, an idle keep-alive socket
timing out is DEBUG; a refused request and a bad request line stay warnings."""

import logging
import time
import unittest
from unittest import mock

from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.conversation.resume import rebuild
from agentic_ui_server.http.server import ApiHandler

from ..support.http_client import call, raw_exchange, stub_app
from ..support.logs import lines
from ..support.stub_session import again, reply

HISTORY = {"replies": [again()], "turns": []}


class HistoryRebuiltTest(unittest.TestCase):
    def test_a_rebuild_is_one_info_line_not_a_warning(self) -> None:
        """[SV-C16] ``history rebuilt`` is the normal recovery path: INFO, kind ``info`` (·), with its counts."""
        with self.assertLogs("agentic_ui_server.conversation.resume", "DEBUG") as logs:
            rebuild(HISTORY, atomic_catalog(), "c")
        self.assertEqual([r.levelno for r in logs.records], [logging.INFO])
        self.assertRegex(lines(logs.records), r"^INFO agentic_ui_server\.conversation\.resume: · c +history rebuilt ")

    def test_over_http_only_the_refusal_is_a_warning(self) -> None:
        """[SV-C16] 409 ``unknown_chat`` (⚠, a refused request) then the resend with history: the rebuild is INFO."""
        app, _ = stub_app(self, {"c": [reply(again())]})
        body = {"chatId": "c", "text": "x", "continued": True}
        with self.assertLogs("agentic_ui_server", "INFO") as logs:
            self.assertEqual(call(app.url, "/prompt", body)[0], 409)
            self.assertEqual(call(app.url, "/prompt", {**body, "history": HISTORY})[0], 200)
        warnings = [r for r in logs.records if r.levelno >= logging.WARNING]
        self.assertEqual(len(warnings), 1, lines(warnings))
        self.assertIn("409", lines(warnings))
        self.assertTrue(any("history rebuilt" in r.getMessage() for r in logs.records if r.levelno == logging.INFO))


class IdleSocketTest(unittest.TestCase):
    def test_an_idle_keep_alive_socket_timing_out_is_debug(self) -> None:
        """[SV-C16] a connection that sends no request within the I/O timeout is closed and logged at DEBUG (before:
        a WARNING ``Request timed out`` with no chat)."""
        with mock.patch.object(ApiHandler, "timeout", 0.3):
            app, _ = stub_app(self, {})
            with self.assertLogs("agentic_ui_server.http", "DEBUG") as logs:
                started = time.monotonic()
                self.assertEqual(raw_exchange(app.url, b""), b"", "closed without an answer")
                self.assertLess(time.monotonic() - started, 4)
        idle = [r for r in logs.records if "Request timed out" in r.getMessage()]
        self.assertEqual([r.levelno for r in idle], [logging.DEBUG], lines(logs.records))
        self.assertEqual([r for r in logs.records if r.levelno >= logging.WARNING], [])

    def test_a_stall_inside_a_request_is_still_a_warning(self) -> None:
        """[SV-C16] the same timeout after the request line and headers arrived (a body that stalls) is a client
        problem: WARNING."""
        stalled = b'POST /api/cancel HTTP/1.1\r\nHost: x\r\nContent-Length: 100\r\n\r\n{"chatId":'
        with mock.patch.object(ApiHandler, "timeout", 0.3):
            app, _ = stub_app(self, {})
            with self.assertLogs("agentic_ui_server.http", "DEBUG") as logs:
                raw_exchange(app.url, stalled)
        timed_out = [r for r in logs.records if "Request timed out" in r.getMessage()]
        self.assertEqual([r.levelno for r in timed_out], [logging.WARNING], lines(logs.records))

    def test_a_bad_request_line_is_still_a_warning(self) -> None:
        """[SV-C16] http.server's other errors keep their warning: a request line that is not HTTP."""
        app, _ = stub_app(self, {})
        with self.assertLogs("agentic_ui_server.http", "DEBUG") as logs:
            raw_exchange(app.url, b"NOT A REQUEST LINE AT ALL\r\n\r\n")
        self.assertTrue([r for r in logs.records if r.levelno == logging.WARNING], lines(logs.records))


if __name__ == "__main__":
    unittest.main()
