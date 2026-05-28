#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js not found. Install Node.js 18+ and run this script again." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "Node.js 18+ is required. Current version: $(node -v)" >&2
  exit 1
fi

PORT="${PORT:-8080}"
HOST="${HOST:-0.0.0.0}"
export PORT HOST

port_is_busy() {
  if command -v ss >/dev/null 2>&1; then
    ss -ltn | awk '{print $4}' | grep -Eq "[:.]$1$"
  elif command -v netstat >/dev/null 2>&1; then
    netstat -ltn | awk '{print $4}' | grep -Eq "[:.]$1$"
  else
    return 1
  fi
}

while port_is_busy "$PORT"; do
  PORT=$((PORT + 1))
  export PORT
done

echo
echo "=========================================="
echo "  LDSSIRG v2 server"
echo "  URL:  http://localhost:$PORT"
echo "  DB:   data/db.json"
echo "  Admin login: slip"
echo "  Admin pass:  slip2026"
echo
echo "  Stop: Ctrl+C"
echo "=========================================="
echo

exec node server.js
