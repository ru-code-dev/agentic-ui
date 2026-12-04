"""The two log formats (ROUND-2 §12): ``pretty`` for a developer watching the terminal, ``json`` for a collector.

A record is one event: a kind (``KINDS``: its symbol and colour), the chat it belongs to, the event text and short
details (``log.event`` carries them as record fields). A plain record (``logger.info("[chat] …")``) gets its kind
from its level and its chat from the ``[chat]`` / ``[chat pid=N]`` prefix of its message.
Pretty: ``HH:MM:SS <symbol> <chat> <event> <key=value …>``, coloured by kind when the stream is a terminal
(``NO_COLOR`` set → never; ``FORCE_COLOR`` → also through a pipe, e.g. the ``pnpm dev`` launcher). The chat column
(``short_chat``, ``CHAT_WIDTH`` wide) shows what tells chats apart: the first chars after a ``word-`` prefix every
client id shares (``chat-9f3a2b…`` → ``9f3a2b``), and an internal chat (id starting with a tab, never a client's)
by its name (``\\tmodels-probe`` → ``models``). JSON: one object per line, ``time`` (ISO, UTC), ``level``,
``kind``, ``chat`` (full id), ``event``, the details as fields, ``logger``.
"""

import json
import logging
import re
import time
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from typing import Any

KINDS: dict[str, tuple[str, str]] = {
    "request": ("→", "34"),
    "agent": ("·", "90"),
    "ok": ("✓", "32"),
    "repair": ("↻", "33"),
    "warning": ("⚠", "38;5;214"),
    "error": ("✗", "31"),
    "server": ("●", "36"),
    "info": ("·", ""),
    "debug": ("·", "2"),
}
"""Event kind → (symbol, ANSI colour): request blue, agent grey, ok green, repair yellow, warning orange, error red,
server cyan; a plain INFO record is uncoloured, a DEBUG one dim."""
LEVELS = {"request": logging.INFO, "agent": logging.INFO, "ok": logging.INFO, "repair": logging.WARNING}
LEVELS |= {"warning": logging.WARNING, "error": logging.ERROR, "server": logging.INFO}
LEVELS |= {"info": logging.INFO, "debug": logging.DEBUG}
CHAT_WIDTH = 6
_DETAIL_CHARS = 120
_CHAT_PREFIX = re.compile(r"^\[([^\s\]]+)(?: ([^\]]+))?\] ")
_ID_PREFIX = re.compile(r"^[A-Za-z]+-(?=.)")  # "chat-" of "chat-9f3a…": shared by every id, tells nothing
_INTERNAL = ("\t", "\\t")  # an internal chat id starts with a tab (raw, or escaped by the redacting filter)
_RESET, _DIM = "\x1b[0m", "\x1b[2m"
Clock = Callable[[], float] | None


def use_colour(stream: Any, environ: Mapping[str, str]) -> bool:
    """Colour on a terminal unless ``NO_COLOR`` (https://no-color.org) or ``TERM=dumb``; ``FORCE_COLOR`` (not ``0``)
    turns it on through a pipe."""
    if environ.get("NO_COLOR"):
        return False
    force = environ.get("FORCE_COLOR")
    if force is not None:
        return force != "0"
    return bool(getattr(stream, "isatty", lambda: False)()) and environ.get("TERM") != "dumb"


def fields(record: logging.LogRecord) -> tuple[str, str | None, str, dict[str, Any]]:
    """``(kind, chat, event, details)`` of a record: as ``log.event`` set them, else from the level and the
    ``[chat]`` prefix (the message is already rendered and redacted by ``RedactingFilter``)."""
    message = record.getMessage()
    kind = getattr(record, "kind", None)
    if kind:
        return kind, getattr(record, "chat", None), message, dict(getattr(record, "details", {}))
    chat = None
    if match := _CHAT_PREFIX.match(message):  # "[chat] …" / "[chat pid=N] …" → chat, "pid=N …"
        chat, message = match.group(1), (match.group(2) + " " if match.group(2) else "") + message[match.end() :]
    level = record.levelno
    kind = "error" if level >= logging.ERROR else "warning" if level >= logging.WARNING else "info"
    return (kind if level >= logging.INFO else "debug"), chat, message, {}


def duration(ms: float) -> str:
    return f"{ms / 1000:.1f}s" if ms >= 1000 else f"{int(ms)}ms"


def shorten(text: str, limit: int = _DETAIL_CHARS) -> str:
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _value(value: Any) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, list | tuple):
        return ",".join(str(v) for v in value) or "-"
    return shorten(str(value))


def pretty_details(details: Mapping[str, Any]) -> str:
    """``key=value`` pairs: ``ms`` as a duration without its key, ``error`` as a shortened ``: text`` tail."""
    parts = [duration(v) if k == "ms" else f"{k}={_value(v)}" for k, v in details.items() if k != "error"]
    tail = f": {shorten(str(details['error']))}" if details.get("error") else ""
    return (" " + " ".join(parts) if parts else "") + tail


def short_chat(chat: str | None) -> str:
    """The chat column: the distinguishing part of the id (after a shared ``word-`` prefix), an internal chat's
    name, ``-`` for no chat; always ``CHAT_WIDTH`` wide."""
    if not chat:
        name = "-"
    elif chat.startswith(_INTERNAL):
        name = chat.lstrip("\t").removeprefix("\\t")
    else:
        name = _ID_PREFIX.sub("", chat)
    return name[:CHAT_WIDTH].ljust(CHAT_WIDTH)


def render(record: logging.LogRecord) -> str:
    """The pretty line without its time and colour: ``<symbol> <chat> <event> <details>``."""
    kind, chat, text, details = fields(record)
    return f"{KINDS.get(kind, KINDS['info'])[0]} {short_chat(chat)} {text}{pretty_details(details)}"


def _created(record: logging.LogRecord, clock: Clock) -> float:
    return clock() if clock else record.created


def _extra(record: logging.LogRecord) -> str:
    extra = (record.exc_text or "") + ("\n" + record.stack_info if record.stack_info else "")
    return "\n" + extra if extra else ""


class PrettyFormatter(logging.Formatter):
    """One line per event; ``colour`` paints it by kind (the time stays dim); ``clock`` replaces the record's time
    (tests)."""

    def __init__(self, colour: bool = False, clock: Clock = None) -> None:
        super().__init__()
        self.colour, self.clock = colour, clock

    def format(self, record: logging.LogRecord) -> str:
        paint = KINDS.get(fields(record)[0], KINDS["info"])[1]
        when = time.strftime("%H:%M:%S", time.localtime(_created(record, self.clock)))
        body = render(record)
        if self.colour:
            when = f"{_DIM}{when}{_RESET}"
            body = f"\x1b[{paint}m{body}{_RESET}" if paint else body
        return f"{when} {body}{_extra(record)}"


class JsonFormatter(logging.Formatter):
    """One JSON object per line with the same fields (the chat id in full, every detail its own field)."""

    def __init__(self, clock: Clock = None) -> None:
        super().__init__()
        self.clock = clock

    def format(self, record: logging.LogRecord) -> str:
        kind, chat, text, details = fields(record)
        when = datetime.fromtimestamp(_created(record, self.clock), UTC).isoformat(timespec="milliseconds")
        obj = {"time": when, "level": record.levelname, "kind": kind, "chat": chat, "event": text}
        obj |= {**details, "logger": record.name}
        if record.exc_text:
            obj["traceback"] = record.exc_text
        return json.dumps(obj, ensure_ascii=False, default=str)
