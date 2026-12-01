#!/usr/bin/env bash
# Deploy QuotaVault image + SPA to DEPLOY_TARGET (host:/path/to/instance).
# Creates or updates the remote instance and restarts containers.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -f "$ROOT/.env" ]]; then
  # shellcheck disable=SC1091
  set -a
  # Only load simple KEY=VALUE lines (ignore exports with spaces awkwardly)
  # shellcheck disable=SC1090
  source <(grep -E '^[A-Za-z_][A-Za-z0-9_]*=' "$ROOT/.env" | sed 's/\r$//')
  set +a
fi

TARGET="${DEPLOY_TARGET:-}"
if [[ -z "$TARGET" || "$TARGET" != *:* ]]; then
  echo "DEPLOY_TARGET must be host:/absolute/instance/dir (set in .env)" >&2
  exit 1
fi

HOST="${TARGET%%:*}"
DIR="${TARGET#*:}"
IMAGE="${IMAGE:-quotavault:1.0}"

echo "==> deploy target: $HOST:$DIR  image=$IMAGE"

echo "==> build (pnpm)"
pnpm run build

echo "==> docker build $IMAGE"
docker build --network=host -t "$IMAGE" -f docker/Dockerfile .

echo "==> load image on $HOST"
docker save "$IMAGE" | ssh "$HOST" "docker load"

echo "==> sync SPA → $DIR/www/"
ssh "$HOST" "mkdir -p '$DIR/www' '$DIR/data' '$DIR/log' '$DIR/nginx'"
rsync -a --delete \
  --exclude='.git' \
  "$ROOT/web/dist/" "$HOST:$DIR/www/"

if [[ -f "$ROOT/docker/nginx.conf" ]]; then
  echo "==> sync nginx config"
  rsync -a "$ROOT/docker/nginx.conf" "$HOST:$DIR/nginx/default.conf"
fi

echo "==> restart instance"
ssh "$HOST" "make -C '$DIR' up"

echo "==> deploy done → $HOST:$DIR"
ssh "$HOST" "make -C '$DIR' addr" || true
