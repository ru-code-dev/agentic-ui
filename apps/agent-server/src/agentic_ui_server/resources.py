"""Bundled data access via ``importlib.resources`` (works inside the zipapp, RESEARCH §G) and agent files.

The agent CLI needs real file paths: ``QWEN_SYSTEM_MD`` (system prompt, the chat's catalog or
``agent.system_prompt_file``) and ``QWEN_CODE_SYSTEM_SETTINGS_PATH`` (``agent.system_settings`` overlay). Both are
written content-addressed to ``<cache_dir>/<sha256>/<name>`` once and passed around as ``AgentFiles``.
``data/`` is generated, never hand-edited (CF-I3): per catalog ``catalog.json`` + ``system-prompt.md`` +
``contract-version.json`` (``catalogs.py`` names the path), and the shared A2UI v0.9 ``common_types.json`` +
``server_to_client.json`` from ``@a2ui/web_core`` (``scripts/sync_data.mjs``, gitignored: ``pnpm build`` writes it).
"""

import hashlib
import json
import os
import tempfile
from dataclasses import dataclass
from importlib import resources
from pathlib import Path
from typing import TYPE_CHECKING, Any

from .settings import AgentSettings

if TYPE_CHECKING:
    from .catalogs import Catalog

PACKAGE = "agentic_ui_server"
SCHEMA_RESOURCES = ("common_types.json", "server_to_client.json")


@dataclass(frozen=True)
class AgentFiles:
    """Paths handed to the agent through env registry rows (``None`` = not set)."""

    system_prompt: str | None = None
    system_settings: str | None = None


def read_data_text(name: str) -> str:
    """Text of ``data/<name>``; ``name`` may be nested (``atomic/catalog.json``), split for the Traversable."""
    resource = resources.files(PACKAGE).joinpath("data", *name.split("/"))
    return resource.read_text(encoding="utf-8")


def read_data_json(name: str) -> Any:
    return json.loads(read_data_text(name))


def system_prompt_text(agent: AgentSettings, catalog: "Catalog") -> str:
    if agent.system_prompt_file:
        return Path(agent.system_prompt_file).read_text(encoding="utf-8")
    return catalog.system_prompt_text


def materialize(cache_dir: str, name: str, text: str) -> Path:
    """Write ``text`` to ``<cache_dir>/<sha256>/<name>`` (atomic, once) and return the path."""
    target = Path(cache_dir) / hashlib.sha256(text.encode("utf-8")).hexdigest() / name
    if target.is_file():
        return target
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=target.parent, prefix=f".{name}.", suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        handle.write(text)
    os.replace(tmp, target)
    return target


def system_prompt_path(agent: AgentSettings, catalog: "Catalog") -> Path:
    return materialize(agent.cache_dir, "system.md", system_prompt_text(agent, catalog))


def agent_files(agent: AgentSettings, catalog: "Catalog") -> AgentFiles:
    settings_path = (
        materialize(agent.cache_dir, "system-settings.json", agent.system_settings) if agent.system_settings else None
    )
    return AgentFiles(str(system_prompt_path(agent, catalog)), str(settings_path) if settings_path else None)
