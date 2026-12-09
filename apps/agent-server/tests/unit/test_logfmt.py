"""ROUND-2 §12 readable log: one line per event kind (pretty, colour and NO_COLOR; json), level filtering, the
format auto-selection and the secret policy. A fixed clock pins the time; the events are emitted exactly as the
server does (``log.event``) or as a plain ``[chat] …`` record."""

import io
import json
import logging
import os
import time
import unittest

from agentic_ui_server import log
from agentic_ui_server.http.server import ApiServer
from agentic_ui_server.logfmt import KINDS, JsonFormatter, PrettyFormatter, duration, short_chat, shorten
from agentic_ui_server.settings import LogSettings

CLOCK = 1_765_000_000.5  # 2025-12-06T05:46:40.500Z; the pretty time is local: the tests pin TZ=UTC
SECRET = "sk-logfmt-secret-0123456789"
CHAT = "chat-9f3a2b7c1d4e5f60"  # the playground's ids: "chat-" + 16 random hex
PROBE = "\tmodels-probe"  # conversation.models.MODELS_PROBE_CHAT: an internal chat, a tab then its name
ESC = "\x1b[31m"
NO_COLOR = {"NO_COLOR": "1"}


class Tty(io.StringIO):
    def isatty(self) -> bool:
        return True


def events(logger: logging.Logger) -> None:
    """Every kind once, with the details the server sends."""
    log.event(logger, "server", None, "listening on %s", "http://127.0.0.1:8787/api", catalog="urn:x:v1", agents=4)
    log.event(logger, "request", CHAT, "/prompt", chars=247, repairOf=None)
    log.event(logger, "agent", CHAT, "agent started", pid=4242)
    log.event(logger, "ok", CHAT, "reply ok", surfaces=1, messages=2, ms=10370, repairs=1)
    log.event(logger, "repair", CHAT, "repair %d/%d", 1, 3, errors=2, error="components[0].size: " + "x" * 200)
    log.event(logger, "warning", CHAT, "history rebuilt", replies=3, skipped=0, turns=2, surfaces=["s1"], ms=12.4)
    log.event(logger, "error", CHAT, "fallback", reason="invalid", attempts=4, errors=1, ms=31000, error=ESC + "bad")
    logger.info("[%s pid=%s] stderr: %s", CHAT, 4242, "booting")
    logger.debug("[%s] turn start (%d chars): %s", CHAT, 5, "hello")
    log.event(logger, "agent", PROBE, "agent started", pid=4243)
    log.ChatLogger(logger, PROBE).warning("agent answered %s (id %s) with error %s", "session/prompt", 3, -32603)


PRETTY = [
    "05:46:40 ● -      listening on http://127.0.0.1:8787/api catalog=urn:x:v1 agents=4",
    "05:46:40 → 9f3a2b /prompt chars=247",
    "05:46:40 · 9f3a2b agent started pid=4242",
    "05:46:40 ✓ 9f3a2b reply ok surfaces=1 messages=2 10.4s repairs=1",
    "05:46:40 ↻ 9f3a2b repair 1/3 errors=2: components[0].size: " + "x" * 99 + "…",
    "05:46:40 ⚠ 9f3a2b history rebuilt replies=3 skipped=0 turns=2 surfaces=s1 12ms",
    "05:46:40 ✗ 9f3a2b fallback reason=invalid attempts=4 errors=1 31.0s: \\x1b[31mbad",
    "05:46:40 · 9f3a2b pid=4242 stderr: booting",
    "05:46:40 · 9f3a2b turn start (5 chars): hello",
    "05:46:40 · models agent started pid=4243",
    "05:46:40 ⚠ models agent answered session/prompt (id 3) with error -32603",
]


def utc(test: unittest.TestCase) -> None:
    """Pin the local time zone of the pretty time to UTC for the test (restored after it)."""
    previous = os.environ.get("TZ")

    def restore() -> None:
        os.environ.pop("TZ", None) if previous is None else os.environ.__setitem__("TZ", previous)
        time.tzset()

    test.addCleanup(restore)
    os.environ["TZ"] = "UTC"
    time.tzset()


class LogFormatTest(unittest.TestCase):
    def setUp(self) -> None:
        self.addCleanup(logging.getLogger(log.LOGGER_NAME).handlers.clear)
        utc(self)

    def capture(self, settings: LogSettings, stream: io.StringIO | None = None, environ=None) -> io.StringIO:
        stream = stream if stream is not None else io.StringIO()
        log.setup_logging(settings, stream, environ=environ, clock=lambda: CLOCK)
        events(log.get_logger("fmt"))
        return stream

    def test_pretty_one_line_per_event_kind(self) -> None:
        """[SV-C16] pretty, NO_COLOR: time, kind symbol, chat (6 chars), event, short details (a duration as
        seconds, the error shortened), one line each; a plain record gets its chat from its ``[chat]`` prefix."""
        out = self.capture(LogSettings(level="DEBUG", format="pretty"), environ=NO_COLOR)
        self.assertEqual(out.getvalue().splitlines(), PRETTY)

    def test_pretty_coloured_by_kind(self) -> None:
        """[SV-C16] on a terminal (TERM set, no NO_COLOR) the line is painted by its kind: request blue, agent
        grey, ok green, repair yellow, warning orange, error red, server cyan; the time dim; a plain INFO plain."""
        out = self.capture(LogSettings(level="DEBUG", format="pretty"), Tty(), environ={"TERM": "xterm-256color"})
        lines = out.getvalue().splitlines()
        kinds = ["server", "request", "agent", "ok", "repair", "warning", "error"]
        for line, kind, plain in zip(lines, kinds, PRETTY, strict=False):
            colour = KINDS[kind][1]
            self.assertEqual(line, f"\x1b[2m{plain[:8]}\x1b[0m \x1b[{colour}m{plain[9:]}\x1b[0m", kind)
        self.assertEqual(lines[7], f"\x1b[2m{PRETTY[7][:8]}\x1b[0m {PRETTY[7][9:]}", "a plain INFO line: no colour")
        self.assertEqual(lines[8], f"\x1b[2m{PRETTY[8][:8]}\x1b[0m \x1b[2m{PRETTY[8][9:]}\x1b[0m", "DEBUG: dim")

    def test_no_color_and_dumb_terminal_and_force_color(self) -> None:
        """[SV-C16] NO_COLOR wins on a terminal; TERM=dumb and a pipe give no colour; FORCE_COLOR colours a pipe."""
        out = self.capture(LogSettings(level="INFO", format="pretty"), Tty(), environ={"NO_COLOR": "1", "TERM": "x"})
        self.assertNotIn("\x1b", out.getvalue())
        out = self.capture(LogSettings(level="INFO", format="pretty"), Tty(), environ={"TERM": "dumb"})
        self.assertNotIn("\x1b", out.getvalue())
        out = self.capture(LogSettings(level="INFO", format="pretty"), io.StringIO(), environ={"TERM": "xterm"})
        self.assertNotIn("\x1b", out.getvalue())
        out = self.capture(LogSettings(level="INFO", format="pretty"), io.StringIO(), environ={"FORCE_COLOR": "1"})
        self.assertIn("\x1b[32m", out.getvalue())

    def test_json_one_object_per_line(self) -> None:
        """[SV-C16] json: one object per line, ISO UTC time, level, kind, the full chat id, event, every detail as
        its own field, the logger; a plain record carries its message as the event."""
        out = self.capture(LogSettings(level="DEBUG", format="json"), environ=NO_COLOR)
        objects = [json.loads(line) for line in out.getvalue().splitlines()]
        self.assertEqual(len(objects), 11)
        self.assertEqual(
            objects[3],
            {
                "time": "2025-12-06T05:46:40.500+00:00",
                "level": "INFO",
                "kind": "ok",
                "chat": CHAT,
                "event": "reply ok",
                "surfaces": 1,
                "messages": 2,
                "ms": 10370,
                "repairs": 1,
                "logger": "agentic_ui_server.fmt",
            },
        )
        kinds = ["server", "request", "agent", "ok", "repair", "warning", "error", "info", "debug", "agent", "warning"]
        self.assertEqual([o["kind"] for o in objects], kinds)
        self.assertEqual(objects[0]["chat"], None)
        self.assertEqual(objects[1]["event"], "/prompt")
        self.assertNotIn("repairOf", objects[1], "a None detail is left out")
        self.assertEqual(objects[4]["event"], "repair 1/3")
        self.assertEqual(objects[5]["surfaces"], ["s1"])
        self.assertEqual((objects[6]["level"], objects[6]["error"]), ("ERROR", "\\x1b[31mbad"))
        self.assertEqual(objects[7]["event"], "pid=4242 stderr: booting")
        self.assertEqual((objects[8]["level"], objects[8]["event"]), ("DEBUG", "turn start (5 chars): hello"))
        self.assertEqual([o["chat"] for o in objects[9:]], ["\\tmodels-probe"] * 2, "the internal id, escaped")

    def test_level_filtering(self) -> None:
        """[SV-C16] at INFO the DEBUG payload line is absent; at WARNING only repair, warning and error remain."""
        out = self.capture(LogSettings(level="INFO", format="pretty"), environ=NO_COLOR)
        self.assertEqual(out.getvalue().splitlines(), PRETTY[:8] + PRETTY[9:])
        out = self.capture(LogSettings(level="WARNING", format="pretty"), environ=NO_COLOR)
        self.assertEqual(out.getvalue().splitlines(), PRETTY[4:7] + PRETTY[10:])

    def test_format_auto_selection(self) -> None:
        """[SV-C16] ``auto`` (the default): pretty on a terminal, json through a pipe; an explicit value wins."""
        self.assertEqual(LogSettings().format, "auto")
        self.assertEqual(log.log_format(LogSettings(), Tty()), "pretty")
        self.assertEqual(log.log_format(LogSettings(), io.StringIO()), "json")
        self.assertEqual(log.log_format(LogSettings(format="json"), Tty()), "json")
        self.assertEqual(log.log_format(LogSettings(format="pretty"), io.StringIO()), "pretty")
        out = self.capture(LogSettings(level="INFO"), Tty(), environ=NO_COLOR)
        self.assertTrue(out.getvalue().startswith("05:46:40 ● "), "a terminal gets the pretty format")
        out = self.capture(LogSettings(level="INFO"), io.StringIO())
        self.assertTrue(out.getvalue().startswith('{"time": "2025-12-06'), "a pipe gets json")

    def test_no_secret_in_either_format(self) -> None:
        """[SV-C16] a registered secret is redacted from the event text, the chat id and every detail (both
        formats); the agent's text in a detail cannot write terminal control sequences (A4-02)."""
        log.register_secret(SECRET)
        for fmt in ("pretty", "json"):
            stream = io.StringIO()
            log.setup_logging(LogSettings(level="DEBUG", format=fmt), stream, environ=NO_COLOR, clock=lambda: CLOCK)
            logger = log.get_logger("fmt")
            log.event(logger, "error", f"c-{SECRET}", "fallback key=%s", SECRET, error=f"{SECRET} {ESC}", key=SECRET)
            logger.debug("[%s] turn start (%d chars): %s", "c", 3, SECRET)
            out = stream.getvalue()
            self.assertNotIn(SECRET, out, fmt)
            self.assertNotIn("\x1b", out, fmt)
            self.assertIn("***", out, fmt)

    def test_traceback_follows_the_line(self) -> None:
        """[SV-C16] an exception record keeps its (redacted) traceback: after the pretty line, a json field."""
        for fmt, needle in (("pretty", "\nTraceback"), ("json", '"traceback": "Traceback')):
            stream = io.StringIO()
            log.setup_logging(LogSettings(level="INFO", format=fmt), stream, environ=NO_COLOR, clock=lambda: CLOCK)
            try:
                raise ValueError("handler bug")
            except ValueError:
                log.get_logger("fmt").exception("[%s] request failed", "c")
            self.assertIn(needle, stream.getvalue(), fmt)
            self.assertIn("ValueError: handler bug", stream.getvalue(), fmt)

    def test_client_gone_is_one_warning_line(self) -> None:
        """[SV-C16] a client that closed its socket before the answer (BrokenPipe / reset) is one ⚠ line, not an
        ERROR with a traceback."""
        stream = io.StringIO()
        log.setup_logging(LogSettings(level="INFO", format="pretty"), stream, environ=NO_COLOR, clock=lambda: CLOCK)
        try:
            raise BrokenPipeError(32, "Broken pipe")
        except BrokenPipeError:
            ApiServer.handle_error(ApiServer.__new__(ApiServer), None, ("127.0.0.1", 5))
        line = "05:46:40 ⚠ -      client 127.0.0.1 went away before its answer: BrokenPipeError(32, 'Broken pipe')"
        self.assertEqual(stream.getvalue(), line + "\n")

    def test_chat_column_tells_chats_apart(self) -> None:
        """[SV-C16, P-09] the chat column is the distinguishing part of the id, never the ``chat-`` prefix every
        playground id shares: the first 6 chars after it; an id without a prefix as is; an internal chat (a tab,
        then its name, raw or escaped) by its name; no chat is ``-``; every column the same width."""
        self.assertEqual(short_chat("chat-9f3a2b7c1d4e5f60"), "9f3a2b")
        self.assertEqual(short_chat("chat-6a1b2c7c1d4e5f60"), "6a1b2c", "another chat differs in the column")
        self.assertEqual(short_chat("chat-log"), "log   ")
        self.assertEqual(short_chat("c"), "c     ")
        self.assertEqual(short_chat("abcdefgh"), "abcdef")
        self.assertEqual(short_chat("x-"), "x-    ", "a prefix with nothing after it stays")
        self.assertEqual(short_chat("\tmodels-probe"), "models")
        self.assertEqual(short_chat("\\tmodels-probe"), "models", "the redacting filter escapes the tab")
        self.assertEqual(short_chat(None), "-     ")
        self.assertEqual({len(short_chat(c)) for c in ("chat-9f3a2b7c1d4e", "c", None, "\tmodels-probe")}, {6})
        self.assertNotIn("\t", short_chat("\tmodels-probe"), "no control character, no escaped one")

    def test_helpers(self) -> None:
        """[SV-C16] durations read as ms below a second and as seconds above; details are shortened on one line."""
        self.assertEqual(
            (duration(12.4), duration(999), duration(1000), duration(10370)), ("12ms", "999ms", "1.0s", "10.4s")
        )
        self.assertEqual(shorten("a\n  b   c"), "a b c")
        self.assertEqual(shorten("x" * 130), "x" * 119 + "…")
        record = logging.LogRecord("n", logging.INFO, "", 0, "[c] plain", (), None)
        self.assertEqual(PrettyFormatter(clock=lambda: CLOCK).format(record), "05:46:40 · c      plain")
        self.assertEqual(json.loads(JsonFormatter(clock=lambda: CLOCK).format(record))["chat"], "c")


if __name__ == "__main__":
    unittest.main()
