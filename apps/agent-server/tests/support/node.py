"""Run a Node referee script of ``tests/agreement/`` on a JSON input (SV-C13 agreement tests).

The referees import ``@a2ui/agent`` and atomic-a2ui (its dist) by package name from
``apps/agent-server/node_modules``, so the tests skip with a reason when ``node`` or the package dependencies are
missing (``pnpm install``).
"""

import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from typing import Any

REPO = Path(__file__).resolve().parents[4]
AGREEMENT = Path(__file__).resolve().parents[1] / "agreement"
SERVER_MODULES = REPO / "apps" / "agent-server" / "node_modules"
AGENT_LIB = SERVER_MODULES / "@a2ui" / "agent" / "src" / "index.js"
# The example payloads: atomic's demos (data files of atomic-a2ui-playground): ``compositions/``, ``components/``.
EXAMPLES = REPO / "packages" / "atomic-a2ui-playground" / "src" / "demos"


def component_example(name: str) -> Path:
    """The demo of component ``name``: ``demos/components/<folder>.json``, the file named like the component's
    folder (lower-case words joined by ``-``: ``KeyValueTable`` → ``key-value-table.json``; a digit starts a word of
    its own or follows one, ``Bar3d`` → ``bar-3d.json`` or ``bar3d.json``), so a name's words are matched to the
    stem with an optional ``-`` before each capital or digit (ATOMIC-R17)."""
    words = [w for w in re.split(r"(?=[A-Z0-9])", name) if w]
    pattern = re.compile("-?".join(re.escape(w) for w in words), re.IGNORECASE)
    found = [p for p in EXAMPLES.glob("components/*.json") if pattern.fullmatch(p.stem)]
    if len(found) != 1:
        raise FileNotFoundError(f"{name}: expected one demo under {EXAMPLES / 'components'}, found {found}")
    return found[0]


def composition_demos() -> list[dict[str, Any]]:
    """atomic's composition demos ``[{id, messages}]``: the data files the kit bundles (sorted by name, id = stem)."""
    files = sorted(EXAMPLES.glob("compositions/*.json"))
    return [{"id": p.stem, "messages": json.loads(p.read_text(encoding="utf-8"))["messages"]} for p in files]


def require_node() -> str:
    node = shutil.which("node")
    if node is None:
        raise unittest.SkipTest("node not on PATH")
    if not AGENT_LIB.is_file():
        raise unittest.SkipTest(f"{AGENT_LIB} missing (run pnpm install)")
    return node


def run_referee(script: str, payload: Any, *args: str, timeout: float = 120) -> Any:
    """``node tests/agreement/<script> <input.json>`` → parsed JSON stdout."""
    node = require_node()
    with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8", delete=False) as handle:
        json.dump(payload, handle, ensure_ascii=False)
    try:
        proc = subprocess.run(
            [node, str(AGREEMENT / script), handle.name, *args],
            cwd=REPO,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=timeout,
            check=False,
        )
    finally:
        Path(handle.name).unlink(missing_ok=True)
    if proc.returncode != 0:
        raise AssertionError(f"{script} exited {proc.returncode}:\n{proc.stderr[-4000:]}")
    return json.loads(proc.stdout)


def same_json(a: Any, b: Any) -> bool:
    """Structural JSON equality: numbers by value (1 == 1.0), booleans never equal numbers."""
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, int | float) and isinstance(b, int | float):
        return float(a) == float(b)
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same_json(a[k], b[k]) for k in a)
    if isinstance(a, list | tuple) and isinstance(b, list | tuple):
        return len(a) == len(b) and all(same_json(x, y) for x, y in zip(a, b, strict=True))
    return type(a) is type(b) and a == b
