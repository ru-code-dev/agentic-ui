"""Build ``apps/agent-server/dist/agentic-ui-server.pyz`` (SV-C2, PLAN §4 P7): the one deployable file.

A stdlib zipapp of ``src/agentic_ui_server`` (code + the generated ``data/``: catalog.json, system-prompt.md and the
A2UI schemas; never ``__pycache__``) with ``#!/usr/bin/env python3`` and the entry ``agentic_ui_server.__main__:main``.
After building it smoke-runs ``--version`` from an empty temp directory (``-I``: no PYTHONPATH, no site, no cwd), so
the code and the bundled data load from inside the zip. The pyz is a build output (gitignored).
Run from the repo root: ``pnpm run server:build`` (also the last step of ``pnpm build``).
"""

import argparse
import shutil
import subprocess
import sys
import tempfile
import zipapp
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
SRC = APP / "src"
PACKAGE = "agentic_ui_server"
TARGET = APP / "dist" / "agentic-ui-server.pyz"
ENTRY = f"{PACKAGE}.__main__:main"
INTERPRETER = "/usr/bin/env python3"
DATA = (
    "catalog.json",
    "system-prompt.md",
    "common_types.json",
    "server_to_client.json",
    "contract-version.json",
)


def _keep(path: Path) -> bool:
    """zipapp filter (paths relative to ``src/``): the package only, no bytecode caches."""
    return path.parts[0] == PACKAGE and "__pycache__" not in path.parts and path.suffix != ".pyc"


def package_files() -> list[str]:
    """Archive name of every file the pyz carries."""
    return [
        path.relative_to(SRC).as_posix()
        for path in sorted((SRC / PACKAGE).rglob("*"))
        if path.is_file() and _keep(path.relative_to(SRC))
    ]


def build(target: Path = TARGET) -> Path:
    missing = [name for name in DATA if not (SRC / PACKAGE / "data" / name).is_file()]
    if missing:
        raise SystemExit(f"build_pyz: bundled data missing {missing} (run pnpm build)")
    target.parent.mkdir(parents=True, exist_ok=True)
    zipapp.create_archive(SRC, target, interpreter=INTERPRETER, main=ENTRY, filter=_keep, compressed=True)
    return target


def smoke(target: Path, python: str = sys.executable) -> str:
    """Run ``--version`` from a copy in an empty temp dir (isolated mode); returns the printed version."""
    with tempfile.TemporaryDirectory(prefix="agentic-ui-pyz-smoke-") as tmp:
        copy = Path(tmp) / target.name
        shutil.copy2(target, copy)
        proc = subprocess.run(
            [python, "-I", str(copy), "--version"], capture_output=True, text=True, cwd=tmp, check=False
        )
    if proc.returncode != 0:
        raise SystemExit(f"build_pyz: smoke run failed ({proc.returncode}): {proc.stderr.strip()}")
    return proc.stdout.strip()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=TARGET, help=f"output file (default {TARGET.relative_to(APP)})")
    args = parser.parse_args(argv)
    target = build(args.out)
    print(f"built {target} ({target.stat().st_size} bytes, {len(package_files())} files): {smoke(target)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
