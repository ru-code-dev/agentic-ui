"""[SV-C13, intent 6] Atomic validator agreement: the reference Python validator (against atomic's catalog) gives
the same verdict as atomic-a2ui's own ``validate`` on a small corpus — one valid payload per atomic component plus
data bindings (a bound Text, a bound action context, a template over an absent key JavaScript objects inherit) and
broken variants (unknown component, unknown prop, wrong token, missing required field, dangling child id, a function
call: atomic has no functions; a path segment web_core's data model refuses, in a binding, an action context, a
template and an ``updateDataModel``).

Cross-reply cases: ``test_atomic_chat_agreement.py``.

Wired into ``check:server-agreement`` (``unittest discover -s tests/agreement``). The Node referee
(``validator-referee.mjs``) runs atomic-a2ui's ``validate``; the Python verdict is ``validate_payload`` against the
bundled atomic catalog. A conforming validator agrees (valid/invalid) on every case.
"""

import unittest

from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.validation import validate_payload

from ..support.node import run_referee

CATALOG_ID = "urn:atomic-a2ui:v1"
V = "v0.9"


def surface(*components: dict) -> list:
    return [
        {"version": V, "createSurface": {"surfaceId": "s", "catalogId": CATALOG_ID}},
        {"version": V, "updateComponents": {"surfaceId": "s", "components": list(components)}},
    ]


ROOT = {"id": "root", "component": "Flex", "direction": "column", "children": ["c"]}


def valid_cases() -> dict[str, list]:
    """One valid payload per atomic component (Grid, Flex, Button, Title, Text, Caption)."""
    return {
        "grid": surface(
            {"id": "root", "component": "Grid", "columns": 2, "gap": "4", "children": ["c"]},
            {"id": "c", "component": "Title", "text": "Grid", "size": "md"},
        ),
        "flex": surface(
            {"id": "root", "component": "Flex", "direction": "row", "gap": "2", "children": ["c"]},
            {"id": "c", "component": "Text", "text": "Flex"},
        ),
        "button": surface(
            ROOT,
            {
                "id": "c",
                "component": "Button",
                "label": "Go",
                "color": "primary",
                "action": {"event": {"name": "go", "context": {"x": 1}}},
            },
        ),
        "title": surface(ROOT, {"id": "c", "component": "Title", "text": "Title", "size": "lg"}),
        "text": surface(ROOT, {"id": "c", "component": "Text", "text": "Body"}),
        "caption": surface(ROOT, {"id": "c", "component": "Caption", "text": "Note", "size": "sm"}),
        "bound-text": surface(ROOT, {"id": "c", "component": "Text", "text": {"path": "/note"}}),
        "bound-context": surface(
            ROOT,
            {
                "id": "c",
                "component": "Button",
                "label": "Go",
                "action": {"event": {"name": "go", "context": {"name": {"path": "/form/name"}}}},
            },
        ),
        "inherited-key-path": surface(
            {"id": "root", "component": "Flex", "children": {"componentId": "c", "path": "/toString"}},
            {"id": "c", "component": "Text", "text": "x"},
        ),
    }


def broken_cases() -> dict[str, list]:
    """One broken variant per failure kind, each built from a valid Title/Flex surface."""
    return {
        "unknown-component": surface(ROOT, {"id": "c", "component": "Nope", "text": "x"}),
        "unknown-prop": surface(ROOT, {"id": "c", "component": "Title", "text": "x", "bogus": 1}),
        "wrong-token": surface(ROOT, {"id": "c", "component": "Title", "text": "x", "size": "huge"}),
        "missing-required": surface(ROOT, {"id": "c", "component": "Title", "size": "md"}),  # no text
        "dangling-child": surface({"id": "root", "component": "Flex", "direction": "column", "children": ["ghost"]}),
        "function-call": surface(
            ROOT, {"id": "c", "component": "Text", "text": {"call": "formatString", "args": {"value": "x"}}}
        ),
        "forbidden-binding-path": surface(ROOT, {"id": "c", "component": "Text", "text": {"path": "/a/constructor"}}),
        "forbidden-context-path": surface(
            ROOT,
            {
                "id": "c",
                "component": "Button",
                "label": "Go",
                "action": {"event": {"name": "go", "context": {"x": {"path": "/__proto__/x"}}}},
            },
        ),
        "forbidden-template-path": surface(
            {"id": "root", "component": "Flex", "children": {"componentId": "c", "path": "/prototype"}},
            {"id": "c", "component": "Text", "text": "x"},
        ),
        "forbidden-data-path": [
            *surface(ROOT, {"id": "c", "component": "Text", "text": "x"}),
            {"version": V, "updateDataModel": {"surfaceId": "s", "path": "/a/__proto__", "value": 1}},
        ],
    }


COMPONENTS_UPDATE = {
    "version": V,
    "updateComponents": {"surfaceId": "s", "components": [ROOT, {"id": "c", "component": "Text", "text": "ok"}]},
}


def themed(theme: dict) -> list:
    create = {"surfaceId": "s", "catalogId": CATALOG_ID, "theme": theme}
    return [{"version": V, "createSurface": create}, COMPONENTS_UPDATE]


def protocol_valid_cases() -> dict[str, list]:
    """Protocol-level fields atomic's catalog accepts: an empty theme, catalogId and metadata on a component."""
    return {
        "theme-empty": themed({}),
        "catalogId-on-component": surface(
            ROOT, {"id": "c", "component": "Title", "text": "x", "catalogId": CATALOG_ID}
        ),
        "metadata-on-component": surface(ROOT, {"id": "c", "component": "Title", "text": "x", "metadata": {"k": "v"}}),
    }


def protocol_broken_cases() -> dict[str, list]:
    """Protocol-level fields atomic's catalog rejects: it declares no theme properties."""
    return {"theme-with-props": themed({"primaryColor": "#ff0000"})}


class AtomicAgreementTest(unittest.TestCase):
    def test_python_and_atomic_validate_agree(self) -> None:
        """[SV-C13] every corpus case gets the same valid/invalid verdict from the Python validator and atomic's."""
        cases = {**valid_cases(), **broken_cases(), **protocol_valid_cases(), **protocol_broken_cases()}
        node = run_referee("validator-referee.mjs", [{"id": cid, "messages": msgs} for cid, msgs in cases.items()])
        node_valid = {r["id"]: r["valid"] for r in node["results"]}
        catalog = atomic_catalog()
        disagreements = []
        for cid, messages in cases.items():
            python_valid = not validate_payload(messages, catalog)
            if python_valid != node_valid[cid]:
                disagreements.append(f"{cid}: python={python_valid} atomic={node_valid[cid]}")
        self.assertEqual(disagreements, [], f"{len(cases)} cases")

    def test_python_and_atomic_validate_agree_on_the_composition_demos(self) -> None:
        """Every composition demo of the atomic kit is valid for the Python validator and for atomic's validate."""
        demos = {demo["id"]: demo["messages"] for demo in run_referee("atomic-demos.mjs", [])}
        self.assertTrue(demos, "no composition demos found")
        node = run_referee("validator-referee.mjs", [{"id": did, "messages": msgs} for did, msgs in demos.items()])
        node_valid = {r["id"]: r["valid"] for r in node["results"]}
        catalog = atomic_catalog()
        for did, messages in demos.items():
            with self.subTest(demo=did):
                self.assertEqual(validate_payload(messages, catalog), [])
                self.assertTrue(node_valid[did])

    def test_the_corpus_splits_valid_from_broken(self) -> None:
        """[SV-C13] the corpus is meaningful: every valid case is valid and every broken case invalid in Python."""
        catalog = atomic_catalog()
        for cid, messages in valid_cases().items():
            with self.subTest(valid=cid):
                self.assertEqual(validate_payload(messages, catalog), [])
        for cid, messages in broken_cases().items():
            with self.subTest(broken=cid):
                self.assertTrue(validate_payload(messages, catalog), f"{cid} must be invalid")
        for cid, messages in protocol_valid_cases().items():
            with self.subTest(protocol_valid=cid):
                self.assertEqual(validate_payload(messages, catalog), [], f"{cid} must be valid")
        for cid, messages in protocol_broken_cases().items():
            with self.subTest(protocol_broken=cid):
                self.assertTrue(validate_payload(messages, catalog), f"{cid} must be invalid")


if __name__ == "__main__":
    unittest.main()
