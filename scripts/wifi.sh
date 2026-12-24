#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -z "${QUIZ_IP:-}" ] && [ "$(uname)" = Darwin ]; then
  device=$(networksetup -listallhardwareports | awk '/Hardware Port: Wi-Fi/{getline; print $2}')
  QUIZ_IP=$(ipconfig getifaddr "${device:-en0}" || true)
fi
export QUIZ_IP
docker compose -f compose.yaml -f compose.wifi.yaml up -d --build
echo "Host on http://localhost:8787   •   Players on http://$QUIZ_IP:8787"
