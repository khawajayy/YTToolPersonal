#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting YTAnalytics Studio..."

# 1. Auto-setup Python venv if missing
if [ ! -f "$ROOT_DIR/backend/.venv/bin/uvicorn" ]; then
  echo "First-time setup: creating Python virtual environment & installing backend packages..."
  python3 -m venv "$ROOT_DIR/backend/.venv"
  "$ROOT_DIR/backend/.venv/bin/python" -m pip install -r "$ROOT_DIR/backend/requirements.txt"
fi

# 2. Auto-setup frontend node_modules if missing
if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "First-time setup: installing frontend npm packages..."
  (cd "$ROOT_DIR/frontend" && npm install)
fi

(
  cd "$ROOT_DIR/backend"
  ./.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
) &
BACKEND_PID=$!

cleanup() {
  echo "Stopping backend..."
  kill "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT

echo "Backend API running at http://127.0.0.1:8000 (PID: $BACKEND_PID)"
echo "Starting Frontend at http://localhost:5173 ..."
cd "$ROOT_DIR/frontend"
npm run dev
