#!/usr/bin/env bash
# One-time setup: Python deps, Chromium for Playwright, and the web UI build.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v uv >/dev/null || { echo "Install uv first: https://docs.astral.sh/uv/"; exit 1; }
command -v npm >/dev/null || { echo "Install Node.js 20+ first: https://nodejs.org"; exit 1; }

uv sync
uv run playwright install chromium
(cd web && npm ci && npm run build)
[ -f .env ] || cp .env.example .env

echo
echo "Done. Start Hit-Sniper with:  uv run hitsniper ui   → http://localhost:8000"
