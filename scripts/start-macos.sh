#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if ! command -v node >/dev/null 2>&1; then
  echo "[t3code-capsule] Node.js >= 22.5 is required." >&2
  exit 1
fi

if [[ "${1:-}" == "--launch-t3" ]]; then
  echo "[t3code-capsule] Launching T3 Code with --remote-debugging-port=0 ..."
  open -a "T3 Code (Beta)" --args --remote-debugging-port=0
  sleep 2
fi

cd "$ROOT_DIR"
exec node src/injector.mjs
