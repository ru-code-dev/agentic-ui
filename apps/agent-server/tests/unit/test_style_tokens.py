"""SV-C21 in the Python validator: every style prop of every component takes its literal theme tokens only.

Each payload is the component's own valid example (``demos/components/<folder>.json`` of atomic-a2ui-playground)
with one style prop changed, so a rejection is about that prop, never a missing required one. Style props = the
catalog's literal-token props of the component and of the ``#/$defs`` groups it includes: a top-level property that
is an ``enum``, or a ``$ref`` to a ``#/$defs`` value definition that holds an ``enum`` (directly, or as a branch of
its ``oneOf``, nested definitions followed: ``MarginLength`` → ``auto``, ``Radius`` → its six tokens; ``Length``
holds none, so a padding is no token prop); an enum nested in a value written inline (an array's items, an
``anyOf`` branch) is not one. Node's verdict for the same variants was compared in A2 (910 cases, no disagreement
on these).
"""

import copy
import json
import unittest

from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.resources import read_data_json
from agentic_ui_server.validation import validate_payload

from ..support.node import component_example

CATALOG = read_data_json("catalog.json")
CALL = {"call": "formatString", "args": {"value": "x"}, "returnType": "string"}
LOCAL = "#/$defs/"


def _def(ref: str, catalog: dict) -> dict | None:
    return catalog["$defs"].get(ref[len(LOCAL) :]) if ref.startswith(LOCAL) else None


def parts(name: str, catalog: dict = CATALOG) -> list[dict]:
    """The component's schema parts: its own ``allOf`` members, an included ``#/$defs`` group resolved."""
    out = []
    for part in catalog["components"][name].get("allOf", []):
        group = _def(part.get("$ref", ""), catalog)
        out.append(group if group is not None else part)
    return out


def _tokens(schema: dict, catalog: dict, depth: int = 0) -> list:
    """The literal tokens of a value definition: its ``enum``, or those of its ``oneOf`` branches and the
    definitions they reference (an inline ``oneOf`` on a property is not followed: that is a value shape)."""
    if "enum" in schema:
        return list(schema["enum"])
    out: list = []
    if depth < 4:
        for branch in schema.get("oneOf", []):
            target = _def(branch.get("$ref", ""), catalog)
            out += _tokens(target if target is not None else branch, catalog, depth + 1)
    return out


def _forms(schema: dict, catalog: dict = CATALOG, depth: int = 0) -> list:
    """One accepted value per form of a value definition: an integer step, pixels, a percentage, each token."""
    if "enum" in schema:
        return list(schema["enum"])
    if schema.get("type") == "integer":
        return [max(0, schema.get("minimum", 0)) + 4]
    if "pattern" in schema:
        return ["12px" if "px" in schema["pattern"] else "50%"]
    out: list = []
    if depth < 4:
        for branch in schema.get("oneOf", []):
            target = _def(branch.get("$ref", ""), catalog)
            out += _forms(target if target is not None else branch, catalog, depth + 1)
    return out


def _prop_tokens(schema: dict, catalog: dict) -> list:
    if not isinstance(schema, dict):
        return []
    if "enum" in schema:
        return list(schema["enum"])
    target = _def(schema.get("$ref", ""), catalog)
    return _tokens(target, catalog) if target is not None else []


def style_props(name: str, catalog: dict = CATALOG) -> dict[str, list]:
    """prop → its token list, for the component's own and included ``#/$defs`` literal-token props."""
    out = {}
    for source in parts(name, catalog):
        for prop, schema in source.get("properties", {}).items():
            tokens = _prop_tokens(schema, catalog)
            if tokens:
                out[prop] = tokens
    return out


def token_props(name: str, catalog: dict = CATALOG) -> set[str]:
    """The props the walk must cover: a property of the component's parts whose own schema is an ``enum`` or a
    ``$ref`` to a value definition with tokens, at the level ``style_props`` reads (a top-level property of the
    component or of an included group) — an enum below it written inline (an array's items, a nested object's
    property, an ``anyOf`` member) is a value shape, not a style token."""
    return {
        prop
        for source in parts(name, catalog)
        for prop, schema in source.get("properties", {}).items()
        if "enum" in schema or (_def(schema.get("$ref", ""), catalog) is not None and _prop_tokens(schema, catalog))
    }


NESTED = {
    "components": {
        "TagList": {
            "allOf": [
                {
                    "properties": {
                        "component": {"const": "TagList"},
                        "tags": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "label": {"type": "string"},
                                    "tone": {"type": "string", "enum": ["info", "warning"]},
                                },
                            },
                        },
                        "w": {"anyOf": [{"enum": ["auto", "full"]}, {"type": "string", "pattern": "^\\d+px$"}]},
                    }
                }
            ]
        },
        "Badge": {
            "allOf": [
                {"$ref": "#/$defs/margins"},
                {"properties": {"component": {"const": "Badge"}, "p": {"$ref": "#/$defs/length"}}},
            ]
        },
    },
    "$defs": {
        "margins": {"properties": {"m": {"$ref": "#/$defs/marginLength"}, "r": {"type": "string", "enum": ["x"]}}},
        "length": {"oneOf": [{"type": "integer"}, {"type": "string", "pattern": "^\\d+px$"}]},
        "marginLength": {"oneOf": [{"$ref": "#/$defs/length"}, {"enum": ["auto"]}]},
    },
}


def example_with(name: str, prop: str, value: object) -> tuple[list, int]:
    """``(messages, index of the component)``: the component's example with ``prop`` set to ``value``."""
    path = component_example(name)
    messages = copy.deepcopy(json.loads(path.read_text(encoding="utf-8"))["messages"])
    for message in messages:
        components = message.get("updateComponents", {}).get("components", [])
        for index, component in enumerate(components):
            if component.get("component") == name:
                component[prop] = value
                return messages, index
    raise AssertionError(f"{path.name} has no {name} component")


class StyleTokensTest(unittest.TestCase):
    def test_every_component_with_tokens_is_walked(self) -> None:
        """[SV-C21] the walk covers every literal-token prop of every catalog component (none silently skipped):
        exactly the props ``token_props`` names, at the level ``style_props`` reads; a component without style
        props is the only kind it finds none for."""
        props = {name: style_props(name) for name in CATALOG["components"]}
        for name, found in props.items():
            with self.subTest(component=name):
                self.assertEqual(set(found), token_props(name))
        self.assertGreaterEqual(sum(len(found) for found in props.values()), 40)

    def test_an_enum_below_the_top_level_is_not_a_style_prop(self) -> None:
        """[SV-C21] a style-less component whose schema holds an enum below its top-level properties (an array of
        objects with an enum member, an ``anyOf`` with an enum branch) has no style prop and the walk expects none;
        an included group's top-level enum is one, so is a ``$ref`` to a value definition with tokens (nested
        definitions followed), while a ``$ref`` to one without tokens (an integer or pixels) is not."""
        self.assertEqual(style_props("TagList", NESTED), {})
        self.assertEqual(token_props("TagList", NESTED), set())
        self.assertIn('"enum"', json.dumps(parts("TagList", NESTED)))
        self.assertEqual(style_props("Badge", NESTED), {"m": ["auto"], "r": ["x"]})
        self.assertEqual(token_props("Badge", NESTED), {"m", "r"})
        self.assertEqual(style_props("Grid")["borderRadius"], ["none", "sm", "md", "lg", "xl", "full"])
        self.assertEqual(style_props("Grid")["maxW"], ["auto", "fit-content", "min-content", "max-content", "none"])
        self.assertNotIn("p", style_props("Grid"))
        self.assertIn("shadow", style_props("Flex"))

    def test_bindings_calls_and_unknown_tokens_are_rejected_at_that_prop(self) -> None:
        """[SV-C21, SV-C7] a {"path"} binding, a function call or an unknown token in any style prop is invalid,
        and the problem names that component's prop."""
        for name in CATALOG["components"]:
            for prop in style_props(name):
                for label, value in (("binding", {"path": "/x"}), ("call", CALL), ("token", "no-such-token")):
                    with self.subTest(component=name, prop=prop, value=label):
                        messages, index = example_with(name, prop, value)
                        paths = [e.path for e in validate_payload(messages, atomic_catalog())]
                        self.assertTrue(paths, "accepted")
                        self.assertTrue(any(p.endswith(f"components[{index}].{prop}") for p in paths), paths)

    def test_every_value_form_is_accepted_and_a_wrong_form_rejected_at_that_prop(self) -> None:
        """[SV-C21, ATOMIC-R17] every prop of every component's own and ``#/$defs`` group properties that references
        a value definition takes every form the definition holds (an integer step, pixels, a percentage, each token,
        nested definitions followed), and a numeric string, a negative or fractional number, a boolean, a stray
        token, rem or a binding is refused at that prop; an unknown prop on a component with groups is refused."""
        wrong = ["4", "16", -1, 1.5, True, "no-such-token", "12rem", "2xl", "full ", {"path": "/x"}]
        walked = 0
        for name in CATALOG["components"]:
            for source in parts(name):
                for prop, schema in source.get("properties", {}).items():
                    definition = _def(schema.get("$ref", ""), CATALOG)
                    if definition is None:
                        continue
                    walked += 1
                    for value in _forms(definition):
                        with self.subTest(component=name, prop=prop, value=value):
                            self.assertEqual(validate_payload(example_with(name, prop, value)[0], atomic_catalog()), [])
                    for value in wrong:
                        with self.subTest(component=name, prop=prop, value=value):
                            messages, index = example_with(name, prop, value)
                            paths = [e.path for e in validate_payload(messages, atomic_catalog())]
                            self.assertTrue(paths, "accepted")
                            self.assertTrue(all(p.endswith(f"components[{index}].{prop}") for p in paths), paths)
        self.assertGreaterEqual(walked, 23 * 2 + 8 + 7 * 3)
        grouped = next(n for n in CATALOG["components"] if any("$ref" in p for p in parts(n)))
        messages, index = example_with(grouped, "bogus", 1)
        paths = [e.path for e in validate_payload(messages, atomic_catalog())]
        self.assertTrue(paths and all(p.endswith(f"components[{index}].bogus") for p in paths), paths)

    def test_every_literal_token_is_accepted(self) -> None:
        """[SV-C21] positive control: each token of each style prop validates on the same example."""
        for name in CATALOG["components"]:
            for prop, tokens in style_props(name).items():
                for token in tokens:
                    with self.subTest(component=name, prop=prop, token=token):
                        self.assertEqual(validate_payload(example_with(name, prop, token)[0], atomic_catalog()), [])


if __name__ == "__main__":
    unittest.main()
