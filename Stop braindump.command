#!/bin/bash
# Stops the braindump server (port 4173).
pids=$(/usr/sbin/lsof -nP -tiTCP:4173 -sTCP:LISTEN)
[ -n "$pids" ] && kill $pids
echo "braindump stopped."
sleep 1
