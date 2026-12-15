#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -f .env ]; then
    umask 077
    printf "POSTGRES_PASSWORD=%s\n" "$(openssl rand -hex 32)" > .env
    printf "PULSE_APP_PASSWORD=%s\n" "$(openssl rand -hex 32)" >> .env
fi
docker info >/dev/null 2>&1 || docker desktop start
docker compose up -d --wait --build
echo "Project Pulse · http://127.0.0.1:8410"
if [ "$(uname)" = Darwin ]; then
    open http://127.0.0.1:8410
fi
