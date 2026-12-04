"""validation/components.py + refs.py: web_core's component rules and Zod strip mode (A3-04, A3-05, A3-07).

The four payloads of the A3 renderer proof (WORKFLOW/review attack/renderer/cases.json): the renderer throws and
shows a blank surface on each, Node's ``validatePayload`` rejects each, and the server returned ``ok`` for each.
Atomic declares no functions: every function call is an unknown function.
"""

import unittest

from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.resources import read_data_json
from agentic_ui_server.validation import validate_payload

CATALOG_ID = read_data_json("catalog.json")["catalogId"]


def surface(*components: dict) -> list:
    return [
        {"version": "v0.9", "createSurface": {"surfaceId": "s", "catalogId": CATALOG_ID}},
        {"version": "v0.9", "updateComponents": {"surfaceId": "s", "components": list(components)}},
    ]


def button(context: dict) -> list:
    return surface(
        {"id": "root", "component": "Flex", "direction": "column", "children": ["title", "go"]},
        {"id": "title", "component": "Title", "text": "Отчёт"},
        {"id": "go", "component": "Button", "label": "Экспорт", "action": {"event": {"name": "x", "context": context}}},
    )


def texts(payload: list) -> list[str]:
    return [e.message for e in validate_payload(payload, atomic_catalog())]


class NestedFunctionsTest(unittest.TestCase):
    def test_context_key_function_or_call_is_a_call(self) -> None:
        """[SV-C7] A3-04: an event-context key named ``function``/``call`` is a call web_core validates; an unknown
        name is ``Unrecognized function`` (the server said ok, the renderer threw)."""
        self.assertIn("Unrecognized function 'csv'", texts(button({"function": "csv"})))
        self.assertIn("Unrecognized function 'Анна'", texts(button({"call": "Анна", "phone": "+7 900"})))

    def test_no_function_is_known(self) -> None:
        """[SV-C7] A3-04: atomic's catalog declares no functions: a call is unknown whatever its name, args or
        slot, also a well-formed call of the A2UI basic functions."""
        calls = [
            {"call": "and", "args": {"value": True}},
            {"call": "required"},
            {"call": "not", "args": {"value": True}},
            {"call": "formatString", "args": {"value": "x"}, "returnType": "string"},
            {"function": "length", "args": {}},
        ]
        for call in calls:
            name = call.get("call") or call["function"]
            with self.subTest(name):
                self.assertIn(f"Unrecognized function '{name}'", texts(button({"ok": call})))
                self.assertIn(
                    f"Unrecognized function '{name}'", texts(surface({"id": "root", "component": "Text", "text": call}))
                )

    def test_call_under_a_path_key_and_in_call_args(self) -> None:
        """[SV-C7] A3-04: fuzz f3247/f2780: a call object under ``path`` or inside another call's args."""
        nested = {"call": "not", "args": {"value": {"path": {"call": "http://x"}}}}
        self.assertIn("Unrecognized function 'http://x'", texts(button({"v": nested})))

    def test_empty_or_null_call_name_is_data(self) -> None:
        """[SV-C7] A3-04: JavaScript ``call ?? function``: an empty name is skipped, a null ``call`` falls through."""
        self.assertEqual(texts(button({"call": ""})), [])
        self.assertIn("Unrecognized function 'z'", texts(button({"call": None, "function": "z"})))

    def test_metadata_is_never_walked(self) -> None:
        """[SV-C7] A3-05: ``metadata`` is a stripped envelope key: any value, no call check (as Node)."""
        text = {"id": "root", "component": "Text", "text": "x", "metadata": {"call": "z"}}
        self.assertEqual(texts(surface(text)), [])


class ComponentIdTest(unittest.TestCase):
    MISSING = "Component 'Text' is missing an 'id'; entries require a valid string 'id'."

    def test_only_empty_id_components(self) -> None:
        """[SV-C7] A3-07: empty-id-only: Node's id text and the missing root (the tree check ran on nothing)."""
        problems = texts(surface({"id": "", "component": "Text", "text": "Привет"}))
        self.assertIn(self.MISSING, problems)
        self.assertIn("Missing root component: No component has id='root'", problems)

    def test_stray_empty_id_component(self) -> None:
        """[SV-C7] A3-07: empty-id-stray: a valid tree plus one ``id: ""`` component is invalid."""
        payload = surface(
            {"id": "root", "component": "Flex", "direction": "column", "children": ["a"]},
            {"id": "a", "component": "Text", "text": "Итого: 3500"},
            {"id": "", "component": "Text", "text": "x"},
        )
        self.assertEqual(texts(payload), [self.MISSING])

    def test_missing_and_non_string_id(self) -> None:
        """[SV-C7] A3-07: a missing or numeric id gets Node's text too (with the schema's own problem)."""
        self.assertIn(self.MISSING, texts(surface({"component": "Text", "text": "x"})))
        self.assertIn(self.MISSING, texts(surface({"id": 5, "component": "Text", "text": "x"})))

    def test_create_without_components_needs_no_root(self) -> None:
        """[SV-C7] A3-07: a created surface that received no components yet is valid (Node: create-only)."""
        self.assertEqual(texts(surface()[:1]), [])


class StripModeTest(unittest.TestCase):
    def test_nested_catalog_objects_strip_unknown_keys(self) -> None:
        """[SV-C7] A3-05: fuzz f703/f1288/f1514: a component's own extra key and an extra key on a binding are
        errors (Zod strict). Atomic has no function and no component with nested catalog objects (option items), so
        those parts of the original case have no atomic counterpart."""
        self.assertTrue(texts(surface({"id": "root", "component": "Text", "text": "x", "bogus": 1})))
        self.assertTrue(texts(surface({"id": "root", "component": "Text", "text": {"path": "/x", "bogus": 1}})))

    def test_component_catalog_id(self) -> None:
        """[SV-C7] A3-05: a component's non-string catalogId is stripped; another catalog's id is not found."""
        text = {"id": "root", "component": "Text", "text": "x"}
        self.assertEqual(texts(surface({**text, "catalogId": 5})), [])
        self.assertEqual(texts(surface({**text, "catalogId": CATALOG_ID})), [])
        self.assertEqual(texts(surface({**text, "catalogId": "urn:other"})), ["Catalog not found: urn:other"])


if __name__ == "__main__":
    unittest.main()
