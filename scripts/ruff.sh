#!/usr/bin/env bash
# DEC-047: runs the ruff of WORKFLOW (else the one on PATH) (scripts/setup-extras.sh) with the repo's dev env, e.g.
# `bash scripts/ruff.sh check apps/agent-server` (root `pnpm run lint:python`, part of `pnpm check`).
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/workflow-env.sh"
ruff="$WORKFLOW_TOOLS/bin/ruff"
[ -x "$ruff" ] || ruff="$(command -v ruff || true)"
[ -n "$ruff" ] || { echo "ruff.sh: no ruff (run: bash scripts/setup-extras.sh)" >&2; exit 1; }
exec "$ruff" "$@"
