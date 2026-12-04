"""Chat use cases over ``SessionManager`` (PLAN §4 P5): prompt, action, cancel, progress, models.

Each chat follows the catalog of its first request: spawn prompt, validator (``checker``), fallback surface and
``contract_version`` (SV-C20, SV-C25). One request = repair loop in the chat's agent session (FIFO, SV-C11, SV-C27
reply modes), bounded by ``timeouts.request_s``; ``QueueFull``/``ManagerClosed`` → 429/503; ``agent.retry``
re-sends the last prompt; duplicate ``/prompt`` or shared ``requestId`` joins the running request (A3-19, A4-08);
``cancel`` ends without the chat lock (A3-10). SV-C28: valid reply → new surface state; ``dataModel`` replaces
data first; ``repairOf`` rolls the latest ``ok`` back (DEC-064). A ``continued`` request for a chat the server does
not hold is ``UnknownChat`` (409) until it comes with ``history``: the chat is rebuilt from it (``resume.py``)."""

import asyncio
import time
from collections.abc import Callable
from typing import Any

from ..agent.errors import AgentStartError
from ..agent.manager import ManagerClosed, SessionManager, TurnCancelled
from ..catalogs import Catalog, default_catalog
from ..log import event, get_logger
from ..settings import Settings
from ..validation import checker
from .chats import Chat, UnknownModel
from .fallback import RETRY_EVENT, fallback_for
from .models import OfferedModels
from .progress import Progress, ProgressBoard
from .prompts import action_prompt, user_prompt
from .repair import Outcome, converse, fallback_outcome
from .resume import UnknownChat, continued_prompt, rebuild
from .turns import ChatSurfaces

_log = get_logger("conversation.service")


class ChatService:
    def __init__(self, settings: Settings, manager: SessionManager, default: Catalog | None = None) -> None:
        self.settings, self.manager = settings, manager
        self._default = default or default_catalog()
        self.board = ProgressBoard()
        self._chats: dict[str, Chat] = {}
        self._offered = OfferedModels(settings, manager)
        manager.on_reap(self._forget)

    def _chat(self, chat_id: str) -> Chat:
        chat = self._chats.setdefault(chat_id, Chat())
        chat.touched = time.monotonic()
        return chat

    async def _continued(self, chat_id: str, continued: bool, history: Any, catalog: Catalog | None) -> Chat:
        """The chat of a request: one this server holds (``history`` ignored), one rebuilt from ``history``, or a new
        one; a ``continued`` request for a chat not held and without ``history`` is ``UnknownChat`` (409)."""
        held = self._chats.get(chat_id)
        if held is not None and held.catalog is not None:
            return self._chat(chat_id)
        if history is not None:  # rebuilt off the loop: a long history must not stall every other chat
            rebuilt = await asyncio.to_thread(rebuild, history, catalog or self._default, chat_id)
            held = self._chats.get(chat_id)
            if held is not None and held.catalog is not None:
                return self._chat(chat_id)
            return self._chat(chat_id).adopt(rebuilt, catalog, self._default)
        if continued:
            raise UnknownChat(f"chat {chat_id!r} is not held by this server (restarted or forgotten): resend history")
        return self._chat(chat_id)

    def contract_version(self, chat_id: str, requested: Catalog | None = None) -> str:
        """DEC-056: the chat's catalog version; before a catalog is set, the requested one, else the service default."""
        return self.chat_catalog(chat_id, requested).contract_version

    def chat_catalog(self, chat_id: str, requested: Catalog | None = None) -> Catalog:
        """The chat's catalog; before one is set, the requested catalog, else the service default."""
        chat = self._chats.get(chat_id)
        return chat.catalog if chat and chat.catalog else requested or self._default

    def _forget(self, now: float, forgotten: list[str]) -> None:
        """Reaper hook (A3-03): drop the state of forgotten chats and of idle chats without a session."""
        idle = self.settings.limits.forget_after_s
        stale = [
            c
            for c, chat in self._chats.items()
            if chat.running is None
            and (c in forgotten or (self.manager.session(c) is None and now - chat.touched > idle))
        ]
        for chat_id in stale:
            self._chats.pop(chat_id, None)
            self.board.forget(chat_id)

    async def prompt(
        self,
        chat_id: str,
        text: str,
        request_id: str | None = None,
        repair_of: str | None = None,
        catalog: Catalog | None = None,
        continued: bool = False,
        history: Any = None,
    ) -> Outcome:
        chat = await self._continued(chat_id, continued, history, catalog)
        chat.use_catalog(catalog, self._default)
        chat.last_prompt = text
        key = ("id", request_id) if request_id else ("prompt", text)
        undo = (lambda s: s.rollback(repair_of, chat_id)) if repair_of else None
        reply = self.settings.reply
        first = user_prompt(text, reply.ui, reply.surfaces)
        need_ui = reply.ui == "always" or bool(repair_of)  # SV-C27: a repair of a rejected UI asks for UI
        return await self._joined(chat_id, key, lambda: self._run(chat_id, first, undo, need_ui))

    async def action(
        self,
        chat_id: str,
        surface_id: str,
        event: dict[str, Any],
        data_model: Any = None,
        request_id: str | None = None,
        catalog: Catalog | None = None,
        continued: bool = False,
        history: Any = None,
    ) -> Outcome:
        chat = await self._continued(chat_id, continued, history, catalog)
        chat.use_catalog(catalog, self._default)
        last = chat.last_prompt
        if event.get("name") == RETRY_EVENT and last is not None:
            _log.info("[%s] %s: re-sending the last prompt", chat_id, RETRY_EVENT)
            return await self.prompt(chat_id, last, request_id=request_id)
        first = action_prompt(surface_id, event, data_model, self.settings.reply.surfaces)
        data = (lambda s: s.replace(s.state.with_data(surface_id, data_model))) if data_model is not None else None
        if not request_id:
            return await self._run(chat_id, first, data)
        return await self._joined(chat_id, ("id", request_id), lambda: self._run(chat_id, first, data))

    async def _joined(self, chat_id: str, key: tuple[str, str], start: Any) -> Outcome:
        """Join the chat's running request with the same key (A3-19, A4-08), else run a new one."""
        chat = self._chat(chat_id)
        if chat.running is not None and chat.running[0] == key and not chat.running[1].done():
            _log.info("[%s] the same request is still running: this one joins it", chat_id)
            return await asyncio.shield(chat.running[1])
        task = asyncio.get_running_loop().create_task(start())
        chat.running = (key, task)
        try:
            return await task
        finally:
            if chat.running is not None and chat.running[1] is task:
                chat.running = None

    async def cancel(self, chat_id: str) -> bool:
        """True when an unfinished request was marked (it ends ``cancelled``: the mark is checked before every turn and
        after every reply, A4-12) or a running turn was cancelled."""
        marked = self.board.request_cancel(chat_id)
        if marked == "queued":
            await self.manager.wake()
        running = await self.manager.cancel(chat_id)
        _log.info("[%s] cancel requested (marked: %s, turn running: %s)", chat_id, marked, running)
        return running or marked is not None

    def progress(self, chat_id: str) -> dict[str, Any] | None:
        progress = self.board.get(chat_id)
        return progress.snapshot() if progress else None

    async def models(self) -> dict[str, Any]:
        """``{"models": [{id, name, description}], "current": id | None}`` as the CLI offers them."""
        return await self._offered.listed()

    async def set_model(self, chat_id: str, model: str) -> None:
        if model:
            ids = {m["id"] for m in (await self.models())["models"]}
            if ids and model not in ids:
                raise UnknownModel(f"model {model!r} is not offered by the agent CLI ({', '.join(sorted(ids))})")
        chat = self._chat(chat_id)
        chat.model, chat.ran_known = model or None, False
        chat.model_version += 1
        _log.info("[%s] model set to %s (applied on the next turn)", chat_id, model or "the CLI default")

    def chat_model(self, chat_id: str) -> str | None:
        """The chosen model until a turn ran, then the model that turn really ran (A3-12: a refused model call
        is not reported as applied)."""
        chat = self._chats.get(chat_id)
        if chat is None:
            return None
        return chat.ran if chat.ran_known else chat.model

    async def _run(
        self, chat_id: str, first: str, prepare: Callable[[ChatSurfaces], Any] | None = None, need_ui: bool = True
    ) -> Outcome:
        chat = self._chat(chat_id)
        catalog = chat.catalog or self._default
        fallback = fallback_for(catalog)
        max_repairs, surface = self.settings.repair.max_attempts, self.settings.reply.fallback == "surface"
        progress = Progress(chat_id, max_repairs + 1)
        self.board.publish(progress, unless_running=True)  # queued: running, attempt 0 (cancellable, A3-01)
        deadline = self.settings.timeouts.request_s
        try:
            async with (
                asyncio.timeout(deadline),
                self.manager.turn(chat_id, lambda: progress.cancel_requested, catalog=catalog) as session,
            ):
                self.board.publish(progress)
                if prepare is not None:
                    prepare(chat.surfaces)
                version = chat.model_version
                shown, shows_fallback = chat.surfaces.without_fallback()
                first, chat.context = continued_prompt(chat.context or "", first), None
                outcome = await converse(
                    session,
                    first,
                    max_repairs=max_repairs,
                    progress=progress,
                    label=chat_id,
                    checker=checker(catalog),
                    fallback_messages=fallback,
                    model=chat.model,
                    state=shown,
                    ui_required=need_ui,
                    fallback_surface=surface,
                )
                self._offered.remember(getattr(session, "models", None))
                outcome.model = getattr(session, "applied_model", None)
                if chat.model_version == version:  # a model chosen during the turn stays the chat's (A4-05)
                    chat.ran, chat.ran_known = outcome.model, True
                if outcome.status == "ok":
                    outcome.turn_id = chat.surfaces.accept_reply(outcome, shown, shows_fallback)
        except TurnCancelled:
            outcome = Outcome("cancelled", attempts=0, duration_ms=int((time.monotonic() - progress.started) * 1000))
        except TimeoutError:
            errors = [*progress.last_errors, f"request exceeded {deadline}s"]
            outcome = self._fallback(chat_id, "timeout", errors, progress, surface, fallback)
        except AgentStartError as exc:
            outcome = self._fallback(chat_id, "start_failed", [str(exc)], progress, surface, fallback)
        if outcome.status == "fallback" and outcome.messages:
            chat.surfaces.show_fallback(catalog, outcome.messages)
        progress.finish({"ok": "done"}.get(outcome.status, outcome.status))
        self.board.publish(progress, unless_running=True)  # e.g. the deadline passed while it was queued
        if outcome.status == "cancelled" and self.manager.closed and not progress.cancel_requested:
            _log.warning("[%s] request stopped by the server shutdown (503, not a user cancel)", chat_id)
            raise ManagerClosed("server shutting down: the request was stopped, retry later")
        if outcome.status == "cancelled":
            event(_log, "warning", chat_id, "cancelled", attempts=outcome.attempts, ms=outcome.duration_ms)
        _log.debug("[%s] request %s: attempts=%d reason=%s", chat_id, outcome.status, outcome.attempts, outcome.reason)
        return outcome

    def _fallback(
        self, chat_id: str, reason: str, errors: list[str], progress: Progress, surface: bool, messages: list[Any]
    ) -> Outcome:
        return fallback_outcome(
            chat_id, reason, errors, progress.attempt, progress.started, surface=surface, fallback_messages=messages
        )
