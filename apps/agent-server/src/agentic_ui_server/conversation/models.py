"""The model list the agent CLI offers (SV-C25): remembered from every session that reported it, probed once in a
session of its own when no chat ran yet (``MODELS_PROBE_CHAT``); the probe needs a free agent slot (A4-06)."""

import asyncio
from typing import Any

from ..agent.errors import AgentStartError
from ..agent.manager import SessionManager
from ..settings import Settings

MODELS_PROBE_CHAT = "\tmodels-probe"  # not printable: the HTTP API refuses it as a chatId, no client chat shares it
"""The log's chat column shows an internal chat (a tab, then its name) by the name: ``models`` (``logfmt``)."""


class OfferedModels:
    def __init__(self, settings: Settings, manager: SessionManager) -> None:
        self.settings, self.manager = settings, manager
        self.known: dict[str, Any] | None = None
        """ACP ``session/new`` ``models`` (``availableModels``, ``currentModelId``) as last reported; None = unknown."""

    def remember(self, models: Any) -> None:
        if isinstance(models, dict) and models.get("availableModels"):
            self.known = models

    async def listed(self) -> dict[str, Any]:
        """``{"models": [{id, name, description}], "current": id | None}`` as the CLI offers them."""
        if self.known is None:
            self.remember(self.manager.live_models())
        if self.known is None:
            await self._probe()
        offered = self.known or {}
        models = [
            {"id": m.get("modelId"), "name": m.get("name") or m.get("modelId"), "description": m.get("description")}
            for m in offered.get("availableModels") or []
            if isinstance(m, dict) and m.get("modelId")
        ]
        return {"models": models, "current": offered.get("currentModelId")}

    async def _probe(self) -> None:
        if not self.manager.free_slot():
            raise AgentStartError("busy", "every agent slot is busy, the model list is not known yet: retry later")
        try:
            async with asyncio.timeout(self.settings.timeouts.start_s), self.manager.turn(MODELS_PROBE_CHAT) as session:
                await session.start()
                models = getattr(session, "models", None)
                self.known = models if isinstance(models, dict) else {}
        except TimeoutError as exc:
            raise AgentStartError(
                "timeout", f"the model probe did not start within {self.settings.timeouts.start_s}s"
            ) from exc
