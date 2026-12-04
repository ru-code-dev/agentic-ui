"""The bundled catalog the server answers in (ATOMIC-SERVER intents 1-3, ATOMIC-FIX4 B6).

One catalog ships in ``data/`` and so in the pyz: atomic (``catalog.json`` + ``system-prompt.md`` +
``contract-version.json``). It is data, read through one code path; the A2UI v0.9 envelope schemas
(``common_types.json``, ``server_to_client.json``) sit next to it.

A chat follows the catalog for the system prompt file it spawns with, the validator its replies are checked against,
the repair loop, the fallback surface and the ``contractVersion`` of every answer (DEC-056). A request may name it
with an optional ``catalogId``: absent → atomic; atomic's id → atomic; any other id → a 400 the HTTP layer raises.
"""

import hashlib
import json
from functools import cached_property

from .resources import read_data_json, read_data_text


class UnknownCatalog(ValueError):
    """A request named a ``catalogId`` no bundled catalog has."""


class Catalog:
    """One bundled catalog, read lazily from ``data/``."""

    def __init__(self, key: str) -> None:
        self.key = key

    def __repr__(self) -> str:
        return f"Catalog({self.key!r})"

    @cached_property
    def catalog_json(self) -> dict:
        return read_data_json("catalog.json")

    @cached_property
    def catalog_id(self) -> str:
        return self.catalog_json["catalogId"]

    @cached_property
    def system_prompt_text(self) -> str:
        return read_data_text("system-prompt.md")

    @cached_property
    def contract_version(self) -> str:
        """DEC-056: the generated ``<catalogId> sha256:<12 hex of catalog.json>`` this catalog answers with."""
        return read_data_json("contract-version.json")["contractVersion"]

    @property
    def computed_contract_version(self) -> str:
        """The same version computed from the bundled catalog.json (the generated constant must equal it)."""
        data = read_data_text("catalog.json").encode("utf-8")
        return f"{json.loads(data)['catalogId']} sha256:{hashlib.sha256(data).hexdigest()[:12]}"


_ATOMIC = Catalog("atomic")
_CATALOGS = (_ATOMIC,)
_BY_ID = {catalog.catalog_id: catalog for catalog in _CATALOGS}


def default_catalog() -> Catalog:
    """Atomic: the catalog of a chat whose first request names none, and of answers without a chat."""
    return _ATOMIC


def atomic_catalog() -> Catalog:
    return _ATOMIC


def known_catalog_ids() -> list[str]:
    return [catalog.catalog_id for catalog in _CATALOGS]


def catalog_for(catalog_id: str) -> Catalog:
    """The catalog a request selects: a known id → its catalog; else ``UnknownCatalog``."""
    try:
        return _BY_ID[catalog_id]
    except KeyError:
        raise UnknownCatalog(f"unknown catalogId {catalog_id!r}; known: {', '.join(known_catalog_ids())}") from None
