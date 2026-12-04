"""HTTP API dispatch (PLAN §4 P6): ``(method, target, body)`` → ``Response`` over the chat service, no sockets.

Routes, fields and status codes come from ``contract.ROUTES``. Requests are checked against the route's fields
(400 names the field). Service calls run on the agent loop through ``run`` (the bridge), so HTTP threads never touch
agent state. A refusal the service raises maps to its status and code (``_REFUSALS``: 400, 409, 429, 503), any other
error → 500, and for ``/prompt``/``/action`` the 500 body is the fallback surface (the page still renders a UI).
"""

import json
import shutil
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlsplit

from .. import __version__
from ..agent.errors import AgentStartError
from ..agent.manager import ManagerClosed, QueueFull
from ..catalogs import Catalog, UnknownCatalog, catalog_for, default_catalog, known_catalog_ids
from ..conversation.fallback import fallback_payload
from ..conversation.repair import Outcome
from ..conversation.resume import BadHistory, UnknownChat
from ..conversation.service import UnknownModel
from ..log import event, get_logger, redact
from ..settings import AgentSettings, Settings
from .contract import Route, find_route, route_prefix

_log = get_logger("http.api")
_TYPES: dict[str, type | tuple[type, ...]] = {"string": str, "object": dict, "boolean": bool, "array": list}
_REFUSALS: tuple[tuple[type[Exception], int, str], ...] = (
    (UnknownCatalog, 400, "unknown_catalog"),
    (UnknownModel, 400, "unknown_model"),
    (BadHistory, 400, "bad_history"),
    (UnknownChat, 409, "unknown_chat"),
    (QueueFull, 429, "queue_full"),
    (ManagerClosed, 503, "shutting_down"),
    (AgentStartError, 503, "agent_unavailable"),
)
Runner = Callable[[Awaitable[Any]], Any]


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status, self.code = status, code


@dataclass
class Response:
    status: int
    body: dict[str, Any] | None
    chat_id: str | None = None
    outcome: str | None = None
    """The request outcome for the access log (``ok`` / ``fallback`` / ``cancelled`` / error code)."""


def agent_found(agent: AgentSettings) -> bool:
    return Path(agent.bin).is_file() or shutil.which(agent.bin) is not None


async def _value(fn: Callable[..., Any], *args: Any) -> Any:
    return fn(*args)


class Api:
    def __init__(self, service: Any, run: Runner, settings: Settings) -> None:
        self.service, self.run, self.settings = service, run, settings
        self.prefix = route_prefix(settings.server.base_path)

    def handle(self, method: str, target: str, body: bytes = b"") -> Response:
        """The response; its agent-originated texts (``message``, ``text``, ``errors``) leave redacted (SV-C16); every
        JSON body carries the chat's catalog ``contractVersion`` (DEC-056): before the chat has one, the catalog the
        request names, else the service default's (atomic)."""
        args: dict[str, Any] = {}
        response = self._handle(method, target, body, args)
        if response.body is not None:
            version = self._contract_version(response.chat_id, args.get("catalogId"))
            response.body = {**_redacted(response.body), "contractVersion": version}
        return response

    def _contract_version(self, chat_id: str | None, catalog_id: Any) -> str:
        """The chat's catalog version; without one, the request's known ``catalogId``, else the service default."""
        requested = catalog_for(catalog_id) if catalog_id in known_catalog_ids() else None
        version = getattr(self.service, "contract_version", None)
        if chat_id is not None and version is not None:
            return self.run(_value(version, chat_id, requested))
        if requested is not None:
            return requested.contract_version
        default = getattr(self.service, "_default", None)
        return default.contract_version if default else default_catalog().contract_version

    def _handle(self, method: str, target: str, body: bytes, args: dict[str, Any]) -> Response:
        """The route's response; ``args`` receives the parsed request (``handle`` reads its ``catalogId``)."""
        split = urlsplit(target)
        path = split.path.rstrip("/")
        if not path.startswith(self.prefix + "/"):
            return _error(404, "not_found", f"no route {split.path}")
        route, known = find_route(method, path[len(self.prefix) :])
        if route is None and known:
            return _error(405, "method_not_allowed", f"{method} not allowed")
        if route is None:
            return _error(404, "not_found", f"no route {split.path}")
        try:
            args.update(self._parse(route, split.query, body))
            self._check(route, args)
            self._arrival(route, args)
            return getattr(self, f"_{route.handler}")(args)
        except ApiError as exc:
            chat = args.get("chatId")
            return _error(exc.status, exc.code, str(exc), chat if isinstance(chat, str) else None)
        except Exception as exc:  # noqa: BLE001 - every failure becomes a logged 500, never a dropped request
            known = next(((status, code) for kind, status, code in _REFUSALS if isinstance(exc, kind)), None)
            if known is not None:
                return _error(*known, str(exc), args.get("chatId"))
            _log.exception("[%s] %s %s failed", args.get("chatId"), method, route.path)
            if route.handler in ("prompt", "action"):
                fallback = fallback_payload(self._safe_catalog(args))
                outcome = Outcome("fallback", fallback, "", [f"server error: {type(exc).__name__}"], 0, "server_error")
                body = {"chatId": args.get("chatId"), **outcome.to_dict()}
                return Response(500, body, args.get("chatId"), "fallback")
            return _error(500, "server_error", type(exc).__name__, args.get("chatId"))

    def _arrival(self, route: Route, a: dict[str, Any]) -> None:
        """The ``→`` line of a ``/prompt`` (its size) or ``/action`` (its event name); the rest stays at DEBUG."""
        if route.handler == "prompt":
            event(_log, "request", a["chatId"], "/prompt", chars=len(a["text"]), repairOf=a.get("repairOf"))
        elif route.handler == "action":
            event(_log, "request", a["chatId"], "/action", name=a["event"].get("name"), surface=a["surfaceId"])

    def _request_catalog(self, args: dict[str, Any]) -> Catalog | None:
        """The catalog a ``/prompt`` / ``/action`` names (``None`` when absent → the chat's default, atomic);
        an unknown id raises ``UnknownCatalog`` (→ 400)."""
        catalog_id = args.get("catalogId")
        return catalog_for(catalog_id) if catalog_id is not None else None

    def _safe_catalog(self, args: dict[str, Any]) -> Catalog:
        """The chat's catalog for the 500 fallback surface, never raising (absent/unknown → atomic)."""
        chat_id = args.get("chatId")
        if chat_id is None:
            return default_catalog()
        try:
            requested = self._request_catalog(args)
        except UnknownCatalog:
            requested = None
        return self.run(_value(self.service.chat_catalog, chat_id, requested))

    def _parse(self, route: Route, query: str, body: bytes) -> dict[str, Any]:
        if route.method == "GET":
            return {k: v[-1] for k, v in parse_qs(query).items()}
        try:
            args = json.loads(body or b"{}")
        except (ValueError, RecursionError) as exc:  # JSONDecodeError, UnicodeDecodeError, int digits limit (A4-03)
            raise ApiError(400, "bad_json", f"body is not JSON: {type(exc).__name__}: {str(exc)[:200]}") from exc
        if not isinstance(args, dict):
            raise ApiError(400, "bad_request", "body must be a JSON object")
        return args

    def _check(self, route: Route, args: dict[str, Any]) -> None:
        for f in route.request:
            if f.name not in args:
                if f.required:
                    raise ApiError(400, "bad_request", f"missing field '{f.name}'")
                continue
            expected = _TYPES.get(f.type)
            if expected and not isinstance(args[f.name], expected):
                raise ApiError(400, "bad_request", f"field '{f.name}' must be a {f.type}")
            value = args[f.name]
            if f.max_length and not (0 < len(value) <= f.max_length and value.isprintable()):
                raise ApiError(400, "bad_request", f"field '{f.name}' must be {f.constraint}")

    def _outcome(self, chat_id: str, outcome: Outcome) -> Response:
        return Response(200, {"chatId": chat_id, **outcome.to_dict()}, chat_id, outcome.status)

    def _prompt(self, a: dict[str, Any]) -> Response:
        catalog = self._request_catalog(a)
        prompt = self.service.prompt(
            a["chatId"], a["text"], a.get("requestId"), a.get("repairOf"), catalog=catalog, **_continued(a)
        )
        return self._outcome(a["chatId"], self.run(prompt))

    def _action(self, a: dict[str, Any]) -> Response:
        action = a["event"]
        if not isinstance(action.get("name"), str) or not action["name"]:
            raise ApiError(400, "bad_request", "field 'event.name' must be a non-empty string")
        if not isinstance(action.get("context", {}), dict):
            raise ApiError(400, "bad_request", "field 'event.context' must be an object")
        more = {"catalog": self._request_catalog(a), **_continued(a)}
        call = self.service.action(a["chatId"], a["surfaceId"], action, a.get("dataModel"), a.get("requestId"), **more)
        return self._outcome(a["chatId"], self.run(call))

    def _cancel(self, a: dict[str, Any]) -> Response:
        cancelled = bool(self.run(self.service.cancel(a["chatId"])))
        return Response(200, {"chatId": a["chatId"], "cancelled": cancelled}, a["chatId"])

    def _progress(self, a: dict[str, Any]) -> Response:
        snap = self.run(_value(self.service.progress, a["chatId"]))
        if snap is None:
            raise ApiError(404, "not_found", f"no request seen for chat {a['chatId']!r}")
        keys = ("state", "attempt", "maxAttempts", "errorCount", "elapsedMs")
        body = {"chatId": a["chatId"], **{k: snap[k] for k in keys}, "errors": snap["lastErrors"]}
        return Response(200, body, a["chatId"], snap["state"])

    def _models(self, a: dict[str, Any]) -> Response:
        offered = self.run(self.service.models())
        chat = a.get("chatId")
        chosen = self.run(_value(self.service.chat_model, chat)) if chat else None
        body = {"models": offered["models"], "default": offered["current"], "current": chosen or offered["current"]}
        return Response(200, body, chat)

    def _set_model(self, a: dict[str, Any]) -> Response:
        self.run(self.service.set_model(a["chatId"], a["model"]))
        model = self.run(_value(self.service.chat_model, a["chatId"])) or ""
        return Response(200, {"chatId": a["chatId"], "model": model}, a["chatId"])

    def _health(self, _: dict[str, Any]) -> Response:
        found = agent_found(self.settings.agent)
        body = {
            "status": "ok" if found else "degraded",
            "version": __version__,
            "agentFound": found,
            "liveSessions": self.run(_value(lambda: self.service.manager.live_count)),
            "maxLiveAgents": self.settings.limits.max_live_agents,
        }
        return Response(200 if found else 503, body, None, body["status"])


def _continued(args: dict[str, Any]) -> dict[str, Any]:
    return {"continued": args.get("continued", False), "history": args.get("history")}


def _redacted(body: dict[str, Any]) -> dict[str, Any]:
    out = dict(body)
    for key in ("message", "text"):
        if isinstance(out.get(key), str):
            out[key] = redact(out[key])
    if isinstance(out.get("errors"), list):
        out["errors"] = [redact(e) if isinstance(e, str) else e for e in out["errors"]]
    return out


def _error(status: int, code: str, message: str, chat_id: str | None = None) -> Response:
    return Response(status, {"error": code, "message": message}, chat_id, code)
