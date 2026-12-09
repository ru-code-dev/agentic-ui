"""Atomic cross-reply agreement: hand-written chats and seeded follow-up fuzzing over atomic's
composition demos, judged per step by the stateful Python validator (against atomic's catalog) and by atomic's own
chat surfaces (``atomic-chat-referee.mjs``: ``AtomicStore`` of the package's Node-safe entry ``atomic-a2ui/validate``
over the schema-only contract, the store the playground's Agent page runs = the checks of
``useA2UIStore().validate``). Every disagreement is reported with its
case. Wired into ``check:server-agreement``.
"""

import unittest

from agentic_ui_server.catalogs import atomic_catalog

from ..support.node import composition_demos, same_json
from .sequences import ROLLBACK, fuzz, judge_chats

CATALOG_ID = "urn:atomic-a2ui:v1"
V = "v0.9"


def comps(*components: dict, sid: str = "s") -> dict:
    return {"version": V, "updateComponents": {"surfaceId": sid, "components": list(components)}}


def data(path: str, value: object, sid: str = "s") -> dict:
    return {"version": V, "updateDataModel": {"surfaceId": sid, "path": path, "value": value}}


def delete(sid: str = "s") -> dict:
    return {"version": V, "deleteSurface": {"surfaceId": sid}}


def create(sid: str = "s") -> dict:
    return {"version": V, "createSurface": {"surfaceId": sid, "catalogId": CATALOG_ID}}


def text(cid: str, value: object = "a") -> dict:
    return {"id": cid, "component": "Text", "text": value}


def flex(*children: str, cid: str = "root") -> dict:
    return {"id": cid, "component": "Flex", "direction": "column", "children": list(children)}


def template(cid: str, path: str, item: str) -> dict:
    return {"id": cid, "component": "Flex", "children": {"componentId": item, "path": path}}


DOT_TEMPLATE = comps(template("root", "/items", "row"), template("row", ".", "cell"), text("cell", {"path": "name"}))


BASE = [
    create(),
    comps(flex("title", "note"), text("title", "Hi"), text("note", {"path": "/note"})),
    data("/note", "n"),
]


def chats() -> dict[str, list]:
    """Hand-written atomic chats: each step one reply; the cross-reply rules in both directions."""
    return {
        "lifecycle": [
            BASE,
            [comps(text("title", "Hello"))],
            [data("/note", "m")],
            [comps(flex("title", "note", "x"), text("x"))],
            [delete()],
        ],
        "unknown-surface": [BASE, [comps(text("root"), sid="s2")]],
        "unknown-surface-data": [BASE, [data("/x", 1, sid="s2")]],
        "unknown-surface-first-reply": [[comps(text("root"))]],
        "delete-unknown-surface": [BASE, [delete("nope")]],
        "delete-then-create": [BASE, [delete(), create(), comps(text("root"))]],
        "delete-unknown-and-create-in-one-reply": [
            BASE,
            [delete("ghost"), create("s2"), comps(text("root"), sid="s2")],
            [comps(text("root", "b"), sid="s2")],
        ],
        "update-after-delete": [BASE, [delete()], [comps(text("root"))]],
        "update-after-delete-same-reply": [BASE, [delete(), comps(text("root"))]],
        "create-shown-surface": [BASE, [create(), comps(text("root"))]],
        "patch-dangling": [BASE, [comps(flex("title", "nope"))]],
        "patch-orphan": [BASE, [comps(text("extra", "new"))]],
        "patch-orphan-by-unlinking": [BASE, [comps(flex("title"))]],
        "patch-cycle": [BASE, [comps(flex("title", cid="title"))]],
        "patch-known-children": [BASE, [comps(flex("note", "title"))]],
        "invalid-step-rolls-back": [
            BASE,
            [comps(flex("title", "x"))],
            [comps(text("x"))],
            [comps(flex("title", "x"), text("x"))],
        ],
        "two-surfaces": [
            [create("a"), comps(text("root"), sid="a")],
            [create("b"), comps(text("root"), sid="b")],
            [delete("a")],
            [comps(text("root", "b2"), sid="b")],
            [comps(text("root"), sid="a")],
        ],
        "data-through-primitive": [BASE, [data("/user", "Ivan")], [data("/user/name", "x")]],
        "bound-object-after-data": [BASE, [data("/note", {"text": "n"})]],
        "repair-recreates-the-rejected-surface": [
            BASE,
            [create("s2"), comps(text("root"), sid="s2")],
            ROLLBACK,
            [create("s2"), comps(text("root"), sid="s2")],
        ],
        "rollback-after-an-invalid-reply-keeps-the-state": [
            BASE,
            [comps(flex("title", "x"))],
            ROLLBACK,
            [comps(text("title", "Hello"))],
        ],
        "dot-template-under-absent-list": [[create(), DOT_TEMPLATE]],
        "dot-template-under-empty-list": [[create(), DOT_TEMPLATE, data("/items", [])]],
        "dot-template-then-data-arrives": [[create(), DOT_TEMPLATE], [data("/items", [["a"]])]],
        "width-arabic-digits": [[create(), comps({"id": "root", "component": "Flex", "w": "٢٤٠px"})]],
        "width-fullwidth-digits": [[create(), comps({"id": "root", "component": "Flex", "w": "２４０px"})]],
        "width-ascii-digits": [[create(), comps({"id": "root", "component": "Flex", "w": "240px"})]],
        "empty-surface-id": [[create(""), comps(text("root"), sid="")]],
        "blank-surface-id": [[create(" "), comps(text("root"), sid=" ")]],
        "nbsp-surface-id": [[create("\u00a0"), comps(text("root"), sid="\u00a0")]],
        "delete-blank-surface-id": [BASE, [delete(" \t")]],
        "spaced-surface-id": [[create("x y"), comps(text("root"), sid="x y")], [delete("x y")]],
    }


def _wrong(judged: list[dict]) -> list[str]:
    """Every disagreement with its case: a different verdict, or a different merged state after a valid reply."""
    out = []
    for step in judged:
        node, python = step["node"], step["python_errors"]
        if node["valid"] != (not python):
            out.append(
                f"{step['chat']}#{step['step']}: atomic={node['error']!r} python={python[:2]}; case={step['messages']}"
            )
        elif node["valid"] and not same_json(node["state"], step["python_state"]):
            out.append(f"{step['chat']}#{step['step']}: merged states differ; case={step['messages']}")
    return out


def _judge(chats_: dict[str, list]) -> list[dict]:
    return judge_chats(chats_)


class AtomicChatAgreementTest(unittest.TestCase):
    def test_cross_reply_chats_agree_per_step(self) -> None:
        """[AR5-02] Every hand-written atomic chat (a reply deleting an unknown surface and creating another is
        valid for both, so the rebuilt server state matches the page): the verdict of each reply and the merged
        state after each valid reply are the same for the Python validator and atomic's chat surfaces; the rules
        hold both ways."""
        judged = _judge(chats())
        self.assertEqual(_wrong(judged), [])
        verdicts = {(s["chat"], s["step"]): s["node"]["valid"] for s in judged}
        self.assertTrue(all(verdicts[("lifecycle", i)] for i in range(5)))
        for chat, step in [
            ("unknown-surface", 1),
            ("unknown-surface-data", 1),
            ("unknown-surface-first-reply", 0),
            ("update-after-delete", 2),
            ("bound-object-after-data", 1),
            ("update-after-delete-same-reply", 1),
            ("create-shown-surface", 1),
            ("patch-dangling", 1),
            ("patch-orphan", 1),
            ("patch-cycle", 1),
            ("two-surfaces", 4),
            ("dot-template-under-absent-list", 0),
            ("dot-template-under-empty-list", 0),
            ("dot-template-then-data-arrives", 0),
            ("dot-template-then-data-arrives", 1),
            ("width-arabic-digits", 0),
            ("width-fullwidth-digits", 0),
            ("empty-surface-id", 0),
            ("blank-surface-id", 0),
            ("nbsp-surface-id", 0),
            ("delete-blank-surface-id", 1),
        ]:
            self.assertFalse(verdicts[(chat, step)], f"{chat}#{step} must be invalid")
        for chat, step in [
            ("delete-then-create", 1),
            ("delete-unknown-surface", 1),
            ("delete-unknown-and-create-in-one-reply", 1),
            ("delete-unknown-and-create-in-one-reply", 2),
            ("patch-known-children", 1),
            ("patch-orphan-by-unlinking", 1),
            ("invalid-step-rolls-back", 3),
            ("two-surfaces", 3),
            ("repair-recreates-the-rejected-surface", 3),
            ("rollback-after-an-invalid-reply-keeps-the-state", 3),
            ("width-ascii-digits", 0),
            ("spaced-surface-id", 0),
            ("spaced-surface-id", 1),
        ]:
            self.assertTrue(verdicts[(chat, step)], f"{chat}#{step} must be valid")

    def test_fuzzed_cross_reply_chats_agree(self) -> None:
        """Seeded follow-up fuzzing over atomic's composition demos (partial/retyped/relinked
        components, data writes, rebinding, delete, recreate, wrong surface): per-step verdict and merged state
        agree; any disagreement is reported with its case."""
        demos = [(f"atomic/{d['id']}", d["messages"]) for d in composition_demos()]
        catalog = atomic_catalog()
        chats_ = {
            k: v
            for seed in (1, 2, 3)
            for k, v in fuzz(demos, seed, 160, catalog, ("Text", "Title", "Caption"), "atomic/").items()
        }
        judged = _judge(chats_)
        invalid = sum(not s["node"]["valid"] for s in judged)
        print(f"\natomic follow-up fuzz: {len(judged)} steps of {len(chats_)} chats, {invalid} invalid")
        self.assertGreater(invalid, len(judged) // 10, "the fuzz reaches invalid follow-ups")
        self.assertEqual(_wrong(judged), [])


if __name__ == "__main__":
    unittest.main()
