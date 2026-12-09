"""Python A2UI validator (SV-C7): every problem of a payload at once (CF-I4), against a given catalog.

``checker(catalog)`` is the checker for one bundled catalog, cached. ``validate_payload(messages, catalog)`` →
list of ``ValidationError(path, message)``; empty = valid (stateless: from an empty state, a surface the payload only
updates is an error). ``validate_step(messages, state, catalog)`` checks a reply against what the chat already shows
(SV-C28) and returns the merged state. The catalog is a REQUIRED argument everywhere: the server passes the chat's, the
hand-over and agreement tooling pass atomic explicitly — no silent default. Schema checks run offline over the
catalog's ``catalog.json`` + the shared A2UI v0.9 ``common_types.json`` / ``server_to_client.json`` (``schema.py``,
``refs.py``); payload and surface rules follow ``@a2ui/agent`` ``validatePayload`` (``structure.py``,
``topology.py``). Agreement with the Node verdict: ``tests/agreement/test_validator_agreement.py``.
"""

from functools import cache
from typing import Any

from ..catalogs import Catalog
from .refs import SchemaRegistry
from .schema import Issue
from .structure import PayloadChecker, Step
from .surfaces import SurfaceState

ValidationError = Issue

__all__ = ["SurfaceState", "ValidationError", "checker", "format_errors", "validate_payload", "validate_step"]


@cache
def checker(catalog: Catalog) -> PayloadChecker:
    return PayloadChecker(SchemaRegistry.for_catalog(catalog))


def validate_payload(messages: Any, catalog: Catalog) -> list[ValidationError]:
    return checker(catalog).check(messages)


def validate_step(messages: Any, state: SurfaceState, catalog: Catalog) -> Step:
    """SV-C28: ``messages`` merged into a copy of a chat's surface state; ``Step.state`` = the merged state when
    valid (None: invalid, the chat keeps ``state``)."""
    return checker(catalog).step(messages, state)


def format_errors(errors: list[ValidationError]) -> str:
    """One line per problem (``<path>: <message>``), the text the repair message quotes."""
    return "\n".join(f"- {error.path}: {error.message}" for error in errors)
