"""CLI of a file the build generates from the server's code (SV-C23): ``--write`` it. The payloads the file shows
are validated first against the bundled
contract (atomic) (A3-24): a token or value change that makes a hand-written payload invalid (the fallback names
tokens and props of the catalog) stops ``pnpm build`` here, naming the problems, instead of shipping an
invalid surface in the hand-over bundle.
"""

import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

from .catalogs import atomic_catalog
from .validation import format_errors, validate_payload


def generator_main(argv: list[str], target: Path, render: Callable[[], str], payloads: dict[str, Any]) -> int:
    """``payloads``: label (where it is written by hand) → messages. Exit 0 written, 1 invalid, 2 usage."""
    catalog = atomic_catalog()
    for label, messages in payloads.items():
        errors = validate_payload(messages, catalog)
        if errors:
            print(
                f"{target.name}: {label} is invalid against the bundled contract (atomic); fix it there:\n"
                f"{format_errors(errors)}",
                file=sys.stderr,
            )
            return 1
    if "--write" not in argv:
        print(f"usage: {target.name} generator --write", file=sys.stderr)
        return 2
    target.write_text(render(), encoding="utf-8")
    print(f"wrote {target}")
    return 0
