"""Rebuilding a chat this server does not hold from the history the client kept (SV-C28 after a restart).

A client that continues a chat sends ``continued: true``; a chat the server does not hold (restarted, or forgotten
by the idle reaper) answers 409 ``unknown_chat`` and the client resends the same request with ``history``:
``replies`` = the A2UI messages of every reply the client applied, oldest first (the surface state is rebuilt from
them, each merged like a reply: an invalid one is ``BadHistory`` → 400; the updates of a surface the rebuilt state
does not hold are left out of their reply, since the client may trim its oldest replies), and ``turns`` = the newest
turns ``{request, text}`` (the model gets them as the earlier conversation, with the shown surfaces). Sizes are capped
(``MAX_REPLIES``, ``MAX_TURNS``, ``MAX_TURN_CHARS``) and so is the work: a rebuild that runs past
``REBUILD_BUDGET_S`` seconds is a ``BadHistory``, so one request cannot burn minutes of CPU (each reply is merged into
a copy of the whole state and its surfaces' bindings are walked again); the body limit caps the rest. A chat the
server holds ignores ``history``. The service runs ``rebuild`` off the event loop.
"""

import json
from dataclasses import dataclass
from time import monotonic
from typing import Any

from ..catalogs import Catalog
from ..log import event, get_logger, printable
from ..validation import SurfaceState, checker
from ..validation.surfaces import COMPONENTS, CREATE, DATA, target
from .fallback import SURFACE_ID
from .prompts import shown_surfaces

_log = get_logger("conversation.resume")
MAX_REPLIES = 500
MAX_TURNS = 40
MAX_TURN_CHARS = 20_000
REBUILD_BUDGET_S = 5.0
"""A legitimate chat at the reply cap rebuilds in about a second; a crafted one needs minutes."""
INTRO = "This chat continues an earlier conversation that this server no longer holds."
TURNS = "The earlier turns, oldest first (the UI they built is on the page):"
TAIL = "Now the new request:"


class BadHistory(ValueError):
    """``history`` is not a chat this server can rebuild (shape, size, or a reply invalid for the catalog)."""


class UnknownChat(LookupError):
    """A ``continued`` request names a chat this server does not hold and carries no ``history``."""


@dataclass(frozen=True)
class Rebuilt:
    state: SurfaceState
    """What the client's applied replies left (SV-C28)."""
    context: str
    """The earlier conversation and the shown surfaces for the model's next turn ("" for an empty history)."""
    last_prompt: str | None
    """The last user prompt of the history (``agent.retry`` re-sends it)."""
    skipped: int
    """Replies that lost messages: they update a surface the rebuilt state does not hold (trimmed older replies)."""


def rebuild(history: Any, catalog: Catalog, label: str = "") -> Rebuilt:
    """The chat's state and the model's context from ``history``; ``BadHistory`` names the first problem."""
    if not isinstance(history, dict):
        raise BadHistory("history must be an object {replies, turns}")
    replies, turns = history.get("replies", []), history.get("turns", [])
    if not isinstance(replies, list) or not isinstance(turns, list):
        raise BadHistory("history.replies and history.turns must be lists")
    if len(replies) > MAX_REPLIES or len(turns) > MAX_TURNS:
        raise BadHistory(f"history holds at most {MAX_REPLIES} replies and {MAX_TURNS} turns")
    state, skipped = SurfaceState(), 0
    check, started = checker(catalog), monotonic()
    limit = f"rebuilding takes more than {REBUILD_BUDGET_S:g} s; send fewer or smaller replies"

    def expired() -> bool:
        return monotonic() - started > REBUILD_BUDGET_S

    for index, messages in enumerate(replies):
        if expired():
            raise BadHistory(f"history.replies[{index}]: {limit}")
        if not isinstance(messages, list) or not messages or not all(isinstance(m, dict) for m in messages):
            raise BadHistory(f"history.replies[{index}] must be a non-empty list of A2UI messages")
        known = _known_part(messages, state)
        if len(known) < len(messages):
            skipped += 1
        if not known:
            continue
        try:
            step = check.step(known, state, expired)
        except TimeoutError:
            raise BadHistory(f"history.replies[{index}]: {limit}") from None
        if step.state is None:
            issue = step.issues[0]
            where = f"history.replies[{index}] is not valid for catalog {catalog.catalog_id}"
            raise BadHistory(printable(f"{where}: {issue.path}: {issue.message}"))
        state = step.state
    lines = [line for index, turn in enumerate(turns) for line in _turn_lines(index, turn)]
    prompts = [t["request"]["text"] for t in turns if t["request"].get("kind") == "prompt"]
    parts = [INTRO, *([f"{TURNS}\n" + "\n".join(lines)] if lines else [])]
    context = "\n\n".join(parts) + shown_surfaces(state.without(SURFACE_ID)) if replies or turns else ""
    details = {"replies": len(replies), "skipped": skipped, "turns": len(turns), "surfaces": sorted(state.surfaces)}
    event(_log, "info", label, "history rebuilt", **details, ms=(monotonic() - started) * 1000)
    return Rebuilt(state, context, prompts[-1] if prompts else None, skipped)


def _known_part(messages: list, state: SurfaceState) -> list:
    """The reply without its updates of a surface neither the state holds nor the reply creates (an older reply was
    trimmed). Everything else stays: what the reply creates, and a delete of an unknown surface (a no-op, as live)."""
    targets = [target(message) for message in messages]
    created = {sid for sid, action in targets if action == CREATE}
    return [
        message
        for message, (sid, action) in zip(messages, targets, strict=True)
        if sid is None or action not in (COMPONENTS, DATA) or sid in state.surfaces or sid in created
    ]


def _turn_lines(index: int, turn: Any) -> tuple[str, str]:
    """``("User: …", "Assistant: …")`` of one history turn, each capped at ``MAX_TURN_CHARS``."""
    where = f"history.turns[{index}]"
    request = turn.get("request") if isinstance(turn, dict) else None
    text = turn.get("text") if isinstance(turn, dict) else None
    if not isinstance(request, dict) or not isinstance(text, str):
        raise BadHistory(f"{where} must be {{request: {{kind, …}}, text}}")
    kind = request.get("kind")
    if kind == "prompt" and isinstance(request.get("text"), str):
        asked = request["text"]
    elif kind == "action" and isinstance(request.get("surfaceId"), str) and isinstance(request.get("event"), dict):
        action = {"surfaceId": request["surfaceId"], "event": request["event"]}
        asked = json.dumps({"action": action}, ensure_ascii=False)
    else:
        raise BadHistory(f"{where}.request must be {{kind: 'prompt', text}} or {{kind: 'action', surfaceId, event}}")
    if len(asked) > MAX_TURN_CHARS or len(text) > MAX_TURN_CHARS:
        raise BadHistory(f"{where} is longer than {MAX_TURN_CHARS} characters")
    who = "User" if kind == "prompt" else "User (an action in the UI)"
    return f"{who}: {printable(asked)}", f"Assistant: {printable(text)}"


def continued_prompt(context: str, first: str) -> str:
    """The rebuilt chat's first turn: the earlier conversation, then the request as it is normally sent."""
    return f"{context}\n\n{TAIL}\n{first}" if context else first
