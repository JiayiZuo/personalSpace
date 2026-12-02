#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
    echo "Create .env from deploy/oracle.env.example and configure the HTTPS hostname and database passwords." >&2
    exit 1
fi

docker compose --profile public config --quiet
docker compose --profile public up -d --build
docker compose --profile public ps
