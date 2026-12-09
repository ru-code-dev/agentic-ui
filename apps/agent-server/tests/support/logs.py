"""Log capture for tests: the pretty line of every record (``logfmt.render``: symbol, chat, event, details) behind
its level and logger name, so an assertion reads like the terminal, e.g. ``ERROR agentic_ui_server.conversation.repair:
✗ c      fallback reason=timeout attempts=1``."""

import logging
from collections.abc import Iterable

from agentic_ui_server.logfmt import render


class TestFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        return f"{record.levelname} {record.name}: {render(record)}" + (
            "\n" + record.exc_text if record.exc_text else ""
        )


def lines(records: Iterable[logging.LogRecord]) -> str:
    """One ``LEVEL logger: <pretty line>`` per captured record (``assertLogs(...).records``)."""
    return "\n".join(TestFormatter().format(record) for record in records)
