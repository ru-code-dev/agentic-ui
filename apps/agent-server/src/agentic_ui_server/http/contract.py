"""The HTTP API contract (PLAN §4 P6; SV-C6, SV-C12, SV-C20, SV-C25) as one table.

``ROUTES`` drives the dispatcher (``api.py``) and the generated ``SERVER-CONTRACT.md`` (the server's own HTTP API
doc, ``contract_doc.py``), so the two never disagree. Paths are relative to ``server.base_path`` (``/api`` or a URL).
The fields live in ``contract_fields.py``.
"""

from dataclasses import dataclass, replace
from urllib.parse import urlsplit

from .contract_fields import (
    CATALOG_ID,
    CHAT_ID,
    CLIENT_CATALOG,
    CONTINUED,
    CONTRACT_VERSION,
    HISTORY,
    OUTCOME,
    PROMPT_TEXT,
    REPAIR_OF,
    REQUEST_ID,
    Field,
)


@dataclass(frozen=True)
class Route:
    method: str
    path: str
    handler: str
    summary: str
    request: tuple[Field, ...] = ()
    """POST: JSON body fields; GET: query parameters."""
    response: tuple[Field, ...] = ()
    statuses: tuple[int, ...] = (200,)
    optional: bool = False
    """A production backend that replaces this server may leave it out (the Agent page then just waits)."""


ROUTES = (
    Route(
        "POST",
        "/prompt",
        "prompt",
        "Pasted data + instruction → valid UI (or the fallback). Waits for the whole turn and repairs (no streaming).",
        (CHAT_ID, PROMPT_TEXT, CATALOG_ID, REQUEST_ID, REPAIR_OF, CONTINUED, HISTORY),
        OUTCOME,
        (200, 400, 409, 413, 429, 500, 503),
    ),
    Route(
        "POST",
        "/action",
        "action",
        "A button action (+ the surface's data model) → UI update. `agent.retry` re-sends the chat's last prompt.",
        (
            CHAT_ID,
            Field("surfaceId", "string", True, "surface the action came from"),
            Field("event", "object", True, "`{name, context?}` from the component's action"),
            Field(
                "dataModel",
                "any",
                False,
                "the surface's current data model (SV-C28: replaces the server's copy of that surface's data before "
                "the reply is checked)",
            ),
            CATALOG_ID,
            REQUEST_ID,
            CONTINUED,
            HISTORY,
        ),
        OUTCOME,
        (200, 400, 409, 413, 429, 500, 503),
    ),
    Route(
        "POST",
        "/cancel",
        "cancel",
        "Cancels the chat's running turn (ACP session/cancel); the waiting /prompt or /action returns `cancelled`.",
        (CHAT_ID, CLIENT_CATALOG),
        (
            CHAT_ID,
            Field(
                "cancelled",
                "boolean",
                True,
                "the chat's unfinished request was marked (it ends `cancelled`) or its running turn got the cancel",
            ),
        ),
        (200, 400),
        optional=True,
    ),
    Route(
        "GET",
        "/progress",
        "progress",
        "Live state of the chat's current (or last) request, for the working message (poll while waiting).",
        (CHAT_ID, CLIENT_CATALOG),
        (
            CHAT_ID,
            Field("state", "string", True, "running, repairing, done, fallback or cancelled"),
            Field("attempt", "integer", True, "current reply number (1 = first reply, 2.. = repairs; 0 = queued)"),
            Field("maxAttempts", "integer", True, "1 + repair.max_attempts"),
            Field("errors", "array", True, "problems of the last invalid reply"),
            Field("errorCount", "integer", True, "len(errors)"),
            Field("elapsedMs", "integer", True, "since the request started (frozen when finished)"),
        ),
        (200, 400, 404),
        optional=True,
    ),
    Route(
        "GET",
        "/models",
        "models",
        "Models the agent CLI offers (ACP session/new), the CLI default and the chat's current choice.",
        (Field("chatId", "string", False, "chat whose choice is reported in `current`", 200), CLIENT_CATALOG),
        (
            Field("models", "array", True, "`[{id, name, description}]` as the CLI lists them"),
            Field("default", "string", False, "the CLI's current model (used when a chat chose none)"),
            Field("current", "string", False, "the chat's model (after a turn: the one it really ran), else `default`"),
        ),
        (200, 503),
        optional=True,
    ),
    Route(
        "POST",
        "/model",
        "set_model",
        "Sets the chat's model (an id from /models; `\"\"` = CLI default); applied on the chat's next turn.",
        (CHAT_ID, Field("model", "string", True, 'model id from /models, or `""`'), CLIENT_CATALOG),
        (CHAT_ID, Field("model", "string", True, 'the chat\'s model now (`""` = CLI default)')),
        (200, 400, 503),
        optional=True,
    ),
    Route(
        "GET",
        "/health",
        "health",
        "Liveness + agent CLI found + live agent processes (503 when the CLI is not found).",
        (),
        (
            Field("status", "string", True, "`ok` or `degraded`"),
            Field("version", "string", True, "server version"),
            Field("agentFound", "boolean", True, "agent.bin resolves to a file"),
            Field("liveSessions", "integer", True, "running agent processes"),
            Field("maxLiveAgents", "integer", True, "limits.max_live_agents"),
        ),
        (200, 503),
        optional=True,
    ),
)
ROUTES = tuple(replace(route, response=(*route.response, CONTRACT_VERSION)) for route in ROUTES)


def route_prefix(base_path: str) -> str:
    """``server.base_path`` → URL path prefix without a trailing slash (``"/"`` → ``""``)."""
    path = urlsplit(base_path).path if "://" in base_path else base_path
    return "/" + path.strip("/") if path.strip("/") else ""


def find_route(method: str, path: str) -> tuple[Route | None, bool]:
    """``(route, path_known)`` for a path relative to the prefix."""
    same_path = [r for r in ROUTES if r.path == path]
    return next((r for r in same_path if r.method == method), None), bool(same_path)
