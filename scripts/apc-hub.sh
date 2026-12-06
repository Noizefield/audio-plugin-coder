#!/usr/bin/env bash
# Start the APC Hub live dashboard (read-only command center).
# Launches hub/server.js (Node stdlib only, loopback 127.0.0.1) and opens
# the dashboard in the default browser. The server never writes or builds;
# its toolchain report runs only version probes such as `python --version`.
# Usage: bash scripts/apc-hub.sh [--port 4872] [--no-open]
set -euo pipefail

PORT=4872
EXTRA=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --port) PORT="$2"; shift 2 ;;
    --port=*) PORT="${1#--port=}"; shift ;;
    --no-open) EXTRA+=(--no-open); shift ;;
    *) shift ;;
  esac
done

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER="$REPO_ROOT/hub/server.js"

if [[ ! -f "$SERVER" ]]; then echo "Hub server not found: $SERVER" >&2; exit 1; fi
if ! command -v node >/dev/null 2>&1; then echo "Node.js (>=18) is required for APC Hub. See docs/hub.md." >&2; exit 1; fi

tool_version() {
  local candidate resolved output first_line
  for candidate in "$@"; do
    resolved="$(command -v "$candidate" 2>/dev/null || true)"
    [[ -n "$resolved" ]] || continue
    output="$("$resolved" --version 2>&1)" || continue
    first_line="${output%%$'\n'*}"
    first_line="${first_line%$'\r'}"
    [[ -n "$first_line" ]] && { printf '%s' "$first_line"; return 0; }
  done
  return 1
}

if [[ -z "${APC_HUB_PYTHON_VERSION:-}" ]]; then
  APC_HUB_PYTHON_VERSION="$(tool_version python3 python 2>/dev/null || true)"
fi
if [[ -z "${APC_HUB_CMAKE_VERSION:-}" ]]; then
  APC_HUB_CMAKE_VERSION="$(tool_version cmake 2>/dev/null || true)"
fi
export APC_HUB_PYTHON_VERSION APC_HUB_CMAKE_VERSION

echo "-> APC Hub starting (http://localhost:$PORT/)"
exec node "$SERVER" --port "$PORT" "${EXTRA[@]}"
