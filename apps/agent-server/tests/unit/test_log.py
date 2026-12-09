"""log.py: secret redaction in records and surfaced text; wire logger truncation; level from settings."""

import io
import logging
import unittest

from agentic_ui_server import log
from agentic_ui_server.settings import LogSettings

SECRET = "sk-test-0123456789abcdef-test-only"


class LogTest(unittest.TestCase):
    def setUp(self) -> None:
        self.stream = io.StringIO()
        self.logger = log.setup_logging(LogSettings(level="DEBUG", acp_wire=True), stream=self.stream)
        self.addCleanup(self.restore)

    def restore(self) -> None:
        for handler in list(self.logger.handlers):
            self.logger.removeHandler(handler)
        self.logger.addHandler(logging.NullHandler())

    def test_env_secrets_redacted_in_records(self) -> None:
        log.register_env_secrets({"AGENTIC_UI_LLM_KEY": SECRET, "PATH": "/usr/bin:/bin", "QWEN_HOME": "/home/x"})
        log.get_logger("t").info("key=%s path=%s", SECRET, "/usr/bin:/bin")
        out = self.stream.getvalue()
        self.assertNotIn(SECRET, out)
        self.assertIn("key=***", out)
        self.assertIn("/usr/bin:/bin", out, "non-secret names are not redacted")

    def test_redact_text_and_short_values_ignored(self) -> None:
        log.register_secret(SECRET)
        log.register_secret("abc")
        self.assertEqual(log.redact(f"tail: {SECRET} abc"), "tail: *** abc")

    def test_wire_logger(self) -> None:
        log.register_secret(SECRET)
        wire = log.make_wire_logger(True)
        wire("->", '{"k":"' + SECRET + '","pad":"' + "x" * 5000 + '"}')
        out = self.stream.getvalue()
        self.assertIn("-> {", out)
        self.assertNotIn(SECRET, out)
        self.assertIn("chars)", out, "long frames are truncated")
        self.assertIsNone(log.make_wire_logger(False))

    def test_level(self) -> None:
        logger = log.setup_logging(LogSettings(level="warning"), stream=self.stream)
        self.assertEqual(logger.level, logging.WARNING)

    def test_strip_ansi(self) -> None:
        """[SV-C16, P-10] colours (SGR), cursor moves, OSC hyperlinks/titles and 2-byte escapes go; text stays."""
        painted = "  jsonrpc: \x1b[32m'2.0'\x1b[39m,\x1b[2K\x1b[1;31mred\x1b[0m "
        painted += "\x1b]8;;http://x\x1b\\link\x1b]8;;\x07 \x1bM end"
        self.assertEqual(log.strip_ansi(painted), "  jsonrpc: '2.0',red link  end")
        self.assertEqual(log.strip_ansi("plain"), "plain")
        self.assertEqual(log.strip_ansi("tab\there"), "tab\there", "other control characters are not its job")

    def test_chat_logger_prefixes_the_chat(self) -> None:
        """[SV-C16, P-11] a ChatLogger's records carry ``[chat] `` (an internal chat's tab escaped, so the prefix
        parses); without a chat the message is unchanged."""
        logger = log.get_logger("test.chatlog")
        with self.assertLogs(logger, logging.INFO) as logs:
            log.ChatLogger(logger, "chat-9f3a2b7c").warning("agent answered %s with error %s", "session/prompt", -32603)
            log.ChatLogger(logger, "\tmodels-probe").info("skipped non-JSON line")
            log.ChatLogger(logger, None).info("no chat")
        messages = [r.getMessage() for r in logs.records]
        self.assertEqual(messages[0], "[chat-9f3a2b7c] agent answered session/prompt with error -32603")
        self.assertEqual(messages[1], "[\\tmodels-probe] skipped non-JSON line")
        self.assertEqual(messages[2], "no chat")


if __name__ == "__main__":
    unittest.main()
