#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="roedvin-test-$$"
export COMPOSE_FILE="$PWD/compose.yaml:$PWD/compose.test.yaml"
export QUIZ_TEST_WIFI_KEY="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
trap 'docker compose down -v' EXIT
docker compose up -d --build --wait
cd web
QUIZ_RESTART=yes QUIZ_URL=http://localhost:8788 npm run e2e
