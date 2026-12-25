#!/usr/bin/env bash
# Start both parts of Vayam on loopback. Stop both with Ctrl+C.
set -euo pipefail
cd "$(dirname "$0")"
root="$(pwd)"
export UV_CACHE_DIR="${UV_CACHE_DIR:-$root/backend/.uv-cache}"
export npm_config_cache="${npm_config_cache:-$root/frontend/.npm-cache}"
(cd backend && uv sync --locked)
if [[ ! -x frontend/node_modules/.bin/vite || frontend/package-lock.json -nt frontend/node_modules/.package-lock.json ]]; then
  (cd frontend && npm ci --no-audit --no-fund)
fi

api_pid=''
ui_pid=''
cleanup() {
  for pid in "$api_pid" "$ui_pid"; do
    if [[ -n "$pid" ]]; then
      kill "$pid" 2>/dev/null || true
    fi
  done
  wait || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
(cd backend && exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app) &
api_pid=$!
(cd frontend && exec node node_modules/vite/bin/vite.js --host 127.0.0.1) &
ui_pid=$!
wait -n "$api_pid" "$ui_pid"
