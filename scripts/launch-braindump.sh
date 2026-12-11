#!/bin/bash
# Starts braindump if it isn't running, then opens it in the default browser.
PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
URL="http://braindump.localhost:4173"

if ! /usr/sbin/lsof -nP -iTCP:4173 -sTCP:LISTEN >/dev/null 2>&1; then
  cd "$PROJECT" || exit 1
  mkdir -p data
  # login shell so node is on PATH even when launched from Finder
  nohup /bin/zsh -lc 'node server.js' >> data/server.log 2>&1 &
  for _ in $(seq 1 40); do
    sleep 0.5
    curl -s -o /dev/null http://127.0.0.1:4173 && break
  done
  if ! curl -s -o /dev/null http://127.0.0.1:4173; then
    osascript -e 'display alert "braindump" message "It did not start. See data/server.log in the project folder."'
    exit 1
  fi
fi
open "$URL"
