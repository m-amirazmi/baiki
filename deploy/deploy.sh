#!/usr/bin/env bash
# Runs on the VPS from /opt/baiki (uploaded by .github/workflows/deploy.yml).
# Expects IMAGE_PREFIX, IMAGE_TAG and REGISTRY_USER in the environment and a GHCR token on stdin.
set -euo pipefail

cd /opt/baiki
: "${IMAGE_PREFIX:?}" "${IMAGE_TAG:?}" "${REGISTRY_USER:?}"

# `read` fails on input without a trailing newline, which set -e turns into a silent exit.
REGISTRY_TOKEN="$(cat)"
printf '%s' "$REGISTRY_TOKEN" | docker login ghcr.io -u "$REGISTRY_USER" --password-stdin
trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT

export IMAGE_PREFIX IMAGE_TAG
dc() { docker compose --env-file .env.production -f docker-compose.prod.yml "$@"; }

dc pull
# Migrations run before the new API container replaces the old one. They are forward-only.
dc run --rm -w /app/packages/db api bunx drizzle-kit migrate
dc up -d --wait --remove-orphans
docker image prune -f >/dev/null
echo "Deployed ${IMAGE_TAG}"
