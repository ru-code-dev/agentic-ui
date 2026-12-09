"""validation/: validate_payload reports every problem at once with Node's texts (SV-C7, CF-I4)."""

import copy
import json
import unittest

from agentic_ui_server.catalogs import atomic_catalog
from agentic_ui_server.resources import read_data_json
from agentic_ui_server.validation import format_errors, validate_payload

from ..support.node import EXAMPLES

CATALOG_ID = read_data_json("catalog.json")["catalogId"]


def card() -> list:
    return json.loads((EXAMPLES / "compositions" / "01-client-card.json").read_text(encoding="utf-8"))["messages"]


def messages(*components: dict) -> list:
    return [
        {"version": "v0.9", "createSurface": {"surfaceId": "s", "catalogId": CATALOG_ID}},
        {"version": "v0.9", "updateComponents": {"surfaceId": "s", "components": list(components)}},
    ]


def texts(payload: list) -> list[str]:
    return [e.message for e in validate_payload(payload, atomic_catalog())]


class ValidatePayloadTest(unittest.TestCase):
    def test_examples_are_valid(self) -> None:
        """[P4-validator, SV-C7] every bundled example validates."""
        for path in sorted([*EXAMPLES.glob("compositions/*.json"), *EXAMPLES.glob("components/*.json")]):
            with self.subTest(path.name):
                self.assertEqual(
                    validate_payload(json.loads(path.read_text(encoding="utf-8"))["messages"], atomic_catalog()), []
                )

    def test_all_errors_in_one_pass(self) -> None:
        """[P4-validator] dangling, orphaned, duplicate and per-component problems are all reported together (CF-I4)."""
        payload = messages(
            {"id": "root", "component": "Flex", "children": ["a", "ghost1", "ghost2"]},
            {"id": "a", "component": "Text", "text": "x", "bogus": 1},
            {"id": "a", "component": "Text", "text": "dup"},
            {"id": "lost1", "component": "Text", "text": "o"},
            {"id": "lost2", "component": "Title", "text": "o", "size": "giant"},
            {"id": "w", "component": "Widget"},
        )
        found = "\n".join(texts(payload))
        for needle in (
            "'ghost1'",
            "'ghost2'",
            "unknown property 'bogus'",
            "Duplicate component ID: 'a'",
            "'lost1' is not reachable",
            "'lost2' is not reachable",
            '"giant"',
            "Unknown component type 'Widget'",
        ):
            self.assertIn(needle, found)

    def test_node_texts_for_envelope_problems(self) -> None:
        """[P4-validator] message-level texts follow @a2ui/agent (version, envelope, object)."""
        good = card()
        self.assertEqual(texts([{"createSurface": {}}]), ["Message 0 states no version, which v0.9 messages require."])
        self.assertIn("states version 'v0.8', but the catalogs target v0.9", texts([{**good[0], "version": "v0.8"}])[0])
        self.assertEqual(texts(["x"]), ["Message 0 is not a JSON object."])
        self.assertIn(
            "unknown message type in envelope. Present keys: [version, nope]",
            texts([{"version": "v0.9", "nope": {}}])[0],
        )

    def test_surface_rules(self) -> None:
        """[P4-validator] unknown catalog, a surface created twice, update before create, update of an uncreated one."""
        good = card()
        self.assertIn(
            "Catalog not found: urn:x",
            texts([{**good[0], "createSurface": {**good[0]["createSurface"], "catalogId": "urn:x"}}, *good[1:]])[0],
        )
        self.assertIn("already exists", " ".join(texts([*good, copy.deepcopy(good[0])])))
        self.assertIn("Surface not found for message", " ".join(texts([*good[1:], good[0]])))
        self.assertIn(
            "Surface not found for message", " ".join(texts(good[1:])), "no surface is assumed: a payload starts empty"
        )

    def test_cycles_on_created_and_unknown_surfaces(self) -> None:
        """[P4-validator] self-references and cycles are rejected, also on a surface the payload never created."""
        cyc = messages(
            {"id": "root", "component": "Flex", "children": ["a"]},
            {"id": "a", "component": "Flex", "children": ["root"]},
        )
        self.assertIn("Circular reference detected involving component 'root'", texts(cyc))
        self.assertTrue(
            any(
                "references itself" in t
                for t in texts(
                    [
                        cyc[1]
                        | {
                            "updateComponents": {
                                "surfaceId": "z",
                                "components": [{"id": "root", "component": "Flex", "children": ["root"]}],
                            }
                        }
                    ]
                )
            )
        )

    def test_style_props_take_tokens_only(self) -> None:
        """[P4-validator, SV-C7] a style prop bound to data, given an unknown token or a numeric string is rejected at
        that prop, and the problem names the forms the prop takes (SV-C21, ATOMIC-R17)."""
        bound = validate_payload(messages({"id": "root", "component": "Flex", "p": {"path": "/c"}}), atomic_catalog())
        self.assertTrue(bound and all(e.path.endswith("components[0].p") for e in bound), bound)
        self.assertEqual(
            [e.message for e in bound],
            [r"must be one of: integer, a string matching ^\d+px$, a string matching ^\d+%$; got object"],
        )
        for value in ("no-such-token", "4"):
            wrong = validate_payload(messages({"id": "root", "component": "Flex", "p": value}), atomic_catalog())
            self.assertTrue(wrong and all(e.path.endswith("components[0].p") for e in wrong), wrong)
            self.assertTrue(any(value in e.message and "pattern" in e.message for e in wrong), wrong)
        self.assertEqual(validate_payload(messages({"id": "root", "component": "Flex", "p": 4}), atomic_catalog()), [])
        auto = validate_payload(
            messages({"id": "root", "component": "Flex", "m": "auto", "p": "auto"}), atomic_catalog()
        )
        self.assertEqual([e.path.rsplit(".", 1)[-1] for e in auto], ["p"])

    def test_format_errors(self) -> None:
        """[P4-validator] one line per problem with its path, for the repair message."""
        errors = validate_payload(messages({"id": "root", "component": "Text"}), atomic_catalog())
        self.assertEqual(
            format_errors(errors), "- messages[1].updateComponents.components[0]: missing required property 'text'"
        )


if __name__ == "__main__":
    unittest.main()
