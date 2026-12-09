"""Boundary chats: one valid/invalid pair per validator rule a single-rule mutant could break unnoticed (A4-33).

Each is a one-step chat of ``sequences.scenarios()`` (so ``validator-cases/cases.json`` carries it and the mutant
test ``test_validator_mutants.py`` kills the mutant): a JS ``$`` before a trailing newline, an integer given 1.5, a
minimum of 1 given 0, an ``@call`` nested 5 vs 6 deep and an ``@path`` with a bad ``~`` inside data, JSON depth 50 vs
51, a self-reference that a later message of the same reply overwrites, a template given by ``dataBinding``, an
empty ``components`` list, a template path ``""`` over an array root; A5-02: a text bound to an object, to a boolean
(and to a number).
"""

import copy
import json
from typing import Any

from ..support.node import component_example


def _example(name: str) -> list:
    return json.loads(component_example(name).read_text(encoding="utf-8"))["messages"]


def _root(messages: list, **props: Any) -> list:
    out = copy.deepcopy(messages)
    comps = next(m for m in out if "updateComponents" in m)["updateComponents"]["components"]
    next(c for c in comps if c["id"] == "root").update(props)
    return out


def _status(messages: list, value: Any) -> list:
    """The Text example with the value its ``status`` text is bound to replaced."""
    out = copy.deepcopy(messages)
    next(m for m in out if "updateDataModel" in m)["updateDataModel"]["value"] = value
    return out


def _with_data(messages: list, value: Any) -> list:
    sid = messages[0]["createSurface"]["surfaceId"]
    return [*messages, {"version": "v0.9", "updateDataModel": {"surfaceId": sid, "path": "/x", "value": value}}]


def _nested(depth: int, make: Any) -> Any:
    value: Any = "v"
    for _ in range(depth):
        value = make(value)
    return value


def boundaries() -> dict[str, list[list]]:
    text, grid = _example("Text"), _example("Grid")
    at_call = lambda v: {"@call": "formatString", "args": {"value": v}}  # noqa: E731
    sid = text[0]["createSurface"]["surfaceId"]
    comps = lambda *c: {"version": "v0.9", "updateComponents": {"surfaceId": sid, "components": list(c)}}  # noqa: E731
    template = lambda **props: [  # noqa: E731
        text[0],
        comps(
            {"id": "root", "component": "Flex", "children": {"componentId": "row", **props}},
            {"id": "row", "component": "Text", "text": {"path": "title"}},
        ),
    ]
    out = {
        "boundary-pattern-trailing-newline": _root(grid, w="240px\n"),
        "boundary-pattern-ok": _root(grid, w="240px"),
        "boundary-integer-1.5": _root(grid, columns=1.5),
        "boundary-integer-2.0": _root(grid, columns=2.0),
        "boundary-minimum-0": _root(grid, columns=0),
        "boundary-minimum-1": _root(grid, columns=1),
        "boundary-at-call-depth-5": _with_data(text, _nested(5, at_call)),
        "boundary-at-call-depth-6": _with_data(text, _nested(6, at_call)),
        "boundary-at-path-tilde": _with_data(text, {"@path": "/a~2"}),
        "boundary-json-depth-50": _with_data(text, _nested(47, lambda v: [v])),
        "boundary-json-depth-51": _with_data(text, _nested(48, lambda v: [v])),
        "boundary-template-databinding": [
            text[0],
            comps(
                {"id": "root", "component": "Flex", "children": {"componentId": "ghost", "dataBinding": "/x"}},
                {"id": "ghost", "component": "Text", "text": "x"},
            ),
        ],
        "boundary-empty-components": [text[0], comps()],
        "boundary-template-path-empty-on-array-root": [
            *template(path=""),
            {"version": "v0.9", "updateDataModel": {"surfaceId": sid, "path": "/", "value": [{"title": "a"}]}},
        ],
        "a5-02-text-bound-to-object": _status(text, {"x": 1}),
        "a5-02-text-bound-to-number": _status(text, 1),
        "a5-02-text-bound-to-boolean": _status(text, True),
        "boundary-cycle-then-overwrite": [
            text[0],
            comps({"id": "root", "component": "Flex", "children": ["root"]}),
            comps({"id": "root", "component": "Text", "text": "x"}),
        ],
    }
    return {name: [messages] for name, messages in out.items()}
