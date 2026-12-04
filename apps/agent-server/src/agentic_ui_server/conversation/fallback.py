"""The fixed "sorry" surface (SV-C9): returned after the repairs are used up or the agent failed.

The surface is atomic's: a Title, a Text and a "Повторить" Button. The Button's action is the event ``agent.retry``
(the page re-sends the last prompt), and the fallback deletes its surface first (a no-op when absent), so a second
fallback in the same chat is valid against the page's surfaces too (SV-C28). The chat's surface state holds the
surface while the page shows it, and the next ``ok`` reply (a text-only one too) starts with ``delete_fallback()``:
the failure card goes once a later turn succeeds. ``fallback_for`` builds it for a
catalog; ``FALLBACK`` is published as ``apps/agent-server/fallback.json`` for the hand-over bundle (SV-C23;
``pnpm build`` writes it with ``python -m agentic_ui_server.conversation.fallback --write``, which refuses an
invalid fallback (A3-24); gitignored). The test suite validates it against the catalog.
"""

import copy
import json
import sys
from pathlib import Path
from typing import Any

from ..catalogs import Catalog, atomic_catalog
from ..generated import generator_main

SURFACE_ID = "agent-fallback"
RETRY_EVENT = "agent.retry"
TITLE = "Не удалось построить интерфейс"
BODY = "Агент не смог подготовить корректный интерфейс. Попробуйте ещё раз."
RETRY_LABEL = "Повторить"
VERSION = "v0.9"
FILE = Path(__file__).resolve().parents[3] / "fallback.json"
_RETRY_BUTTON = {"id": "retry", "component": "Button", "label": RETRY_LABEL, "action": {"event": {"name": RETRY_EVENT}}}


def _atomic_components() -> list[dict[str, Any]]:
    return [
        {
            "id": "root",
            "component": "Flex",
            "direction": "column",
            "align": "center",
            "gap": "4",
            "children": ["title", "body", "retry"],
        },
        {"id": "title", "component": "Title", "text": TITLE, "size": "md"},
        {"id": "body", "component": "Text", "text": BODY},
        _RETRY_BUTTON,
    ]


def delete_fallback() -> dict[str, Any]:
    """The message that takes the fallback surface off the page."""
    return {"version": VERSION, "deleteSurface": {"surfaceId": SURFACE_ID}}


def fallback_for(catalog: Catalog) -> list[dict[str, Any]]:
    components = _atomic_components()
    return [
        delete_fallback(),  # SV-C28: valid again in the same chat
        {"version": VERSION, "createSurface": {"surfaceId": SURFACE_ID, "catalogId": catalog.catalog_id}},
        {"version": VERSION, "updateComponents": {"surfaceId": SURFACE_ID, "components": components}},
    ]


FALLBACK = fallback_for(atomic_catalog())


def fallback_payload(catalog: Catalog) -> list[dict[str, Any]]:
    """A fresh copy of the fallback for the chat's catalog (callers may hand it to JSON encoders or renderers)."""
    return copy.deepcopy(fallback_for(catalog))


def fallback_json() -> str:
    return json.dumps(FALLBACK, ensure_ascii=False, indent=2) + "\n"


if __name__ == "__main__":
    sys.exit(generator_main(sys.argv, FILE, fallback_json, {"the fallback (conversation/fallback.py)": FALLBACK}))
