#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME="roedvin-test-$$"
export COMPOSE_FILE="$PWD/compose.yaml:$PWD/compose.test.yaml"
trap 'docker compose down -v' EXIT
docker compose up -d --build --wait
cd web
QUIZ_RESTART=yes QUIZ_URL=http://localhost:8788 npm run e2e
