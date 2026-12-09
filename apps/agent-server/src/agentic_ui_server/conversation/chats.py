"""Per-chat records of ``ChatService`` (``service.py``): the chosen model, the last prompt, the running request and
the surface state (SV-C28)."""

import asyncio
import time
from dataclasses import dataclass, field

from ..catalogs import Catalog
from .resume import Rebuilt
from .turns import ChatSurfaces


class UnknownModel(ValueError):
    """``set_model`` named a model the CLI does not offer."""


@dataclass
class Chat:
    catalog: Catalog | None = None
    """The catalog of the chat's first request (intent 2): its prompt, validator, fallback and version."""
    model: str | None = None
    """The chosen model (None = CLI default)."""
    ran: str | None = None
    ran_known: bool = False
    """``ran``: the model the chat's last turn really ran (the session's applied model), known after a turn."""
    model_version: int = 0
    """Bumped by every ``set_model``: a turn records what it ran only if no newer choice arrived meanwhile (A4-05)."""
    last_prompt: str | None = None
    context: str | None = None
    """A chat rebuilt from the client's history (``resume.py``): the earlier conversation, sent with the next turn."""
    running: tuple[tuple[str, str], asyncio.Task] | None = None
    """The chat's running request (its join key, its task): ``("prompt", text)`` or ``("id", requestId)``."""
    surfaces: ChatSurfaces = field(default_factory=ChatSurfaces)
    """SV-C28: what the page shows after the chat's valid replies (DEC-064: the latest one can be undone)."""
    touched: float = field(default_factory=time.monotonic)

    def adopt(self, rebuilt: Rebuilt, requested: Catalog | None, default: Catalog) -> "Chat":
        """A chat the server did not hold, rebuilt from the client's history (``resume.py``): its catalog, its surface
        state, the earlier conversation for the model and the last prompt."""
        self.use_catalog(requested, default)
        self.surfaces, self.context, self.last_prompt = (
            ChatSurfaces(rebuilt.state),
            rebuilt.context,
            rebuilt.last_prompt,
        )
        return self

    def use_catalog(self, requested: Catalog | None, default: Catalog) -> Catalog:
        """Intent 2: the chat keeps the catalog of its first request (``default`` when it named none)."""
        if self.catalog is None:
            self.catalog = requested or default
        return self.catalog
