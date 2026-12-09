"""Component rules of web_core 0.14 ``PayloadValidator.validateComponent`` beyond the schema (A3-04, A3-07).

``@a2ui/agent`` ``validatePayload`` runs it on every component of every ``updateComponents`` message:

- ``id``: missing, not a string or empty → Node's "Component '<type>' is missing an 'id'; …" (the schema's
  ``ComponentId`` is a plain string, so ``""`` passes it, and the renderer throws on it).
- envelope keys ``id``, ``component``, ``catalogId``, ``metadata`` are stripped before the property checks:
  ``metadata`` and a non-string ``catalogId`` are never checked (``refs.py`` opens them on every component), a
  string ``catalogId`` other than the bundled catalog is ``Catalog not found``.
- function calls (``validateNestedFunctions``): every object anywhere below the remaining properties whose
  ``call`` (else ``function``: JavaScript ``??``) is a non-empty string IS a call, whatever slot holds it (an action
  ``context`` value, a binding, another call's args). Atomic's catalog declares no functions, so every call is
  ``Unrecognized function '<name>'``; there is no argument count, depth or args schema to check.
"""

from typing import Any

from .refs import SchemaRegistry
from .schema import Issue

ENVELOPE_KEYS = ("id", "component", "catalogId", "metadata")


def _js_template(value: Any) -> str:
    """``${value}`` of a component type in Node's text (absent → ``undefined``)."""
    if value is None:
        return "undefined"
    return value if isinstance(value, str) else str(value)


class ComponentRules:
    def __init__(self, registry: SchemaRegistry) -> None:
        self.registry = registry

    def check(self, comp: Any, path: str) -> list[Issue]:
        if not isinstance(comp, dict):
            return []
        cid = comp.get("id")
        if not isinstance(cid, str) or not cid:
            kind = _js_template(comp.get("component"))
            return [Issue(path, f"Component '{kind}' is missing an 'id'; entries require a valid string 'id'.")]
        issues = []
        catalog_id = comp.get("catalogId")
        if isinstance(catalog_id, str) and catalog_id != self.registry.catalog_id:
            issues.append(Issue(f"{path}.catalogId", f"Catalog not found: {catalog_id}"))
        props = {k: v for k, v in comp.items() if k not in ENVELOPE_KEYS}
        return issues + self._calls(props, path)

    def _calls(self, root: dict, path: str) -> list[Issue]:
        """Iterative walk (depth is bounded by ``integrity.py`` before this runs)."""
        issues: list[Issue] = []
        stack: list[tuple[Any, str]] = [(v, f"{path}.{k}") for k, v in reversed(root.items())]
        while stack:
            value, where = stack.pop()
            if isinstance(value, list):
                stack.extend((item, f"{where}[{i}]") for i, item in reversed(list(enumerate(value))))
                continue
            if not isinstance(value, dict):
                continue
            key = "call" if value.get("call") is not None else "function"
            name = value.get(key)
            if isinstance(name, str) and name:
                issues.append(Issue(f"{where}.{key}", f"Unrecognized function '{name}'"))
            stack.extend((v, f"{where}.{k}") for k, v in reversed(value.items()))
        return issues
