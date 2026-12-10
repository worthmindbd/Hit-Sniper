#!/usr/bin/env bash
# Start the dev servers: API on :8000 (auto-reload) and the Vite UI on :5173.
# Running it again while it's already running stops the old servers and starts fresh ones.
# Ctrl-C stops both.
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")"

API_PORT=8000
WEB_PORT=5173
PIDFILE=data/.dev.pids
mkdir -p data

# Kill a process group and wait (up to ~5s) for it to go away.
kill_group() {
  local pgid=$1
  kill -0 -- "-$pgid" 2>/dev/null || return 0
  kill -TERM -- "-$pgid" 2>/dev/null || true
  for _ in $(seq 50); do
    kill -0 -- "-$pgid" 2>/dev/null || return 0
    sleep 0.1
  done
  kill -KILL -- "-$pgid" 2>/dev/null || true
}

# Stop servers started by a previous run of this script.
stop_previous() {
  [[ -f $PIDFILE ]] || return 0
  echo "Stopping previous dev servers…"
  local script_pid groups
  read -r script_pid groups <"$PIDFILE" || true
  for pgid in $groups; do kill_group "$pgid"; done
  kill -TERM "$script_pid" 2>/dev/null || true
  rm -f "$PIDFILE"
}

# Free a port if it's still held by an old hitsniper/vite process (e.g. one started by hand).
free_port() {
  local port=$1 pid cmd
  for pid in $(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null); do
    cmd=$(tr '\0' ' ' <"/proc/$pid/cmdline" 2>/dev/null || true)
    if [[ $cmd == *hitsniper* || $cmd == *uvicorn* || $cmd == *vite* ]]; then
      echo "Stopping leftover process on :$port (pid $pid)"
      kill -TERM "$pid" 2>/dev/null || true
    else
      echo "Port $port is in use by another program (pid $pid: $cmd). Free it and try again." >&2
      exit 1
    fi
  done
  for _ in $(seq 50); do
    lsof -t -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1 || return 0
    sleep 0.1
  done
  echo "Port $port is still busy." >&2
  exit 1
}

stop_previous
free_port "$API_PORT"
free_port "$WEB_PORT"

[[ -d web/node_modules ]] || (cd web && npm install)

API_PGID=""
WEB_PGID=""

cleanup() {
  trap - INT TERM EXIT
  echo
  echo "Shutting down…"
  [[ -n $API_PGID ]] && kill_group "$API_PGID"
  [[ -n $WEB_PGID ]] && kill_group "$WEB_PGID"
  # Only remove the pidfile if it's still ours (a newer run may have replaced it).
  if [[ -f $PIDFILE ]] && [[ $(cut -d' ' -f1 "$PIDFILE") == "$$" ]]; then rm -f "$PIDFILE"; fi
}
trap cleanup INT TERM EXIT

# Each server runs in its own process group so it can be stopped with all its children.
setsid uv run hitsniper ui --reload --port "$API_PORT" \
  > >(stdbuf -oL sed 's/^/[api] /') 2>&1 &
API_PGID=$!

setsid bash -c "cd web && exec npm run dev -- --strictPort --port $WEB_PORT" \
  > >(stdbuf -oL sed 's/^/[web] /') 2>&1 &
WEB_PGID=$!

echo "$$ $API_PGID $WEB_PGID" >"$PIDFILE"

echo "API → http://localhost:$API_PORT   UI → http://localhost:$WEB_PORT   (Ctrl-C to stop, rerun to restart)"

# Exit when either server dies; the trap stops the other one.
wait -n "$API_PGID" "$WEB_PGID" || true
