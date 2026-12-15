#!/usr/bin/env bash
# Runs one k6 scenario against the local mock API.
# usage: ./run-scenario.sh scenarios/smoke.js smoke
set -u
SCENARIO="${1:?scenario file}"
NAME="${2:?output name}"
K6="${K6:-/tmp/k6-v0.54.0-linux-amd64/k6}"
PORT="${PORT:-8081}"

cd "$(dirname "$0")"
python3 mock-api/server.py --port "$PORT" > /tmp/mock-$NAME.log 2>&1 &
SERVER_PID=$!
sleep 2

BASE_URL="http://127.0.0.1:$PORT" "$K6" run "$SCENARIO" \
  --summary-export "results/$NAME-summary.json" \
  --quiet \
  > "results/$NAME.txt" 2>&1
STATUS=$?

kill "$SERVER_PID" 2>/dev/null
wait "$SERVER_PID" 2>/dev/null

echo "exit=$STATUS"
tail -30 "results/$NAME.txt"
