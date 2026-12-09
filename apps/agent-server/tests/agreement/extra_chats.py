"""Chats beyond ``sequences.scenarios()``: the DEC-064 repair chats."""

from .sequences import BASE, ROLLBACK, button, comps, create, flex, text


def repair_scenarios() -> dict[str, list]:
    """DEC-064 chats with ``ROLLBACK`` steps (not validator cases: a bundle case is a chat without a client)."""
    shown2 = [create("s2"), comps(text("root"), sid="s2")]
    return {
        "dec064-repair-recreates-the-rejected-surface": [
            BASE,
            shown2,
            ROLLBACK,
            [create("s2"), comps(text("root"), sid="s2")],
        ],
        "dec064-control-without-rollback": [BASE, shown2, [create("s2"), comps(text("root"), sid="s2")]],
        "dec064-rollback-of-the-first-reply": [shown2, ROLLBACK, [comps(text("root"), sid="s2")], shown2],
        "dec064-rollback-after-an-invalid-reply-keeps-the-state": [
            BASE,
            [comps(flex("title", "x"))],
            ROLLBACK,
            [comps(text("title", "Hello"))],
        ],
        "dec064-rollback-restores-the-retyped-component": [
            BASE,
            [comps(text("save", "x"))],
            ROLLBACK,
            [comps(button("save", "y"))],
        ],
    }
