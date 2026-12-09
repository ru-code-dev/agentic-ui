"""The server's Python-generated files in the build (A3-24): refused when invalid.

A3-24 (review attack/remap/r01): a token narrowed in the contract left ``pnpm build`` exiting 0 while shipping a
fallback that names it (invalid UI as the bundle's own "sorry" surface); here Flex.align loses ``center``.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from ..support.node import REPO

APP = REPO / "apps" / "agent-server"


def _without(node: object, token: str) -> None:
    """Drop ``token`` from every ``align`` enum of a catalog."""
    if isinstance(node, dict):
        if "align" in node.get("properties", {}):
            enum = node["properties"]["align"].get("enum")
            if isinstance(enum, list) and token in enum:
                enum.remove(token)
        for value in node.values():
            _without(value, token)
    elif isinstance(node, list):
        for item in node:
            _without(item, token)


class GeneratedFilesTest(unittest.TestCase):
    def test_invalid_fallback_stops_the_build(self) -> None:
        """[SV-C9, SV-C23] A3-24: with "center" gone from the contract, ``fallback --write`` (and so ``pnpm build``,
        via scripts/server-artifacts.mjs) exits 1 naming align and writes nothing; contract_doc refuses the same."""
        with tempfile.TemporaryDirectory(dir=REPO / "WORKFLOW" / "tmp") as tmp:
            src = Path(tmp) / "src"
            shutil.copytree(APP / "src", src, ignore=shutil.ignore_patterns("__pycache__"))
            catalog_file = src / "agentic_ui_server" / "data" / "catalog.json"
            catalog = json.loads(catalog_file.read_text(encoding="utf-8"))
            _without(catalog, "center")
            catalog_file.write_text(json.dumps(catalog), encoding="utf-8")
            env = {**os.environ, "PYTHONPATH": str(src)}
            for module in ("agentic_ui_server.conversation.fallback", "agentic_ui_server.http.contract_doc"):
                with self.subTest(module):
                    run = subprocess.run(
                        [sys.executable, "-m", module, "--write"], cwd=tmp, env=env, capture_output=True, text=True
                    )
                    self.assertEqual(run.returncode, 1, run.stderr)
                    self.assertIn("align", run.stderr)
                    self.assertIn("invalid against the bundled contract", run.stderr)
            self.assertEqual(sorted(p.name for p in Path(tmp).iterdir()), ["src"], "nothing written")


if __name__ == "__main__":
    unittest.main()
