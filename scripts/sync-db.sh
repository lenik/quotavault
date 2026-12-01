#!/usr/bin/env bash
# Sync SQLite data dir between local repo and DEPLOY_TARGET.
#   upload   — local data/ overwrites remote (stops remote backend briefly)
#   download — remote data/ overwrites local
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

MODE="${1:-}"
if [[ "$MODE" != "upload" && "$MODE" != "download" ]]; then
  echo "usage: $0 upload|download" >&2
  exit 1
fi

if [[ -f "$ROOT/.env" ]]; then
  set -a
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
LOCAL_DATA="$ROOT/data"
REMOTE_DATA="$DIR/data"
EXCLUDES=(--exclude='*.db-journal' --exclude='*.db-wal' --exclude='*.db-shm')

mkdir -p "$LOCAL_DATA"
ssh "$HOST" "mkdir -p '$REMOTE_DATA'"

if [[ "$MODE" == "upload" ]]; then
  test -f "$LOCAL_DATA/quotavault.db" || {
    echo "missing $LOCAL_DATA/quotavault.db" >&2
    exit 1
  }
  echo "==> upload-db: $LOCAL_DATA/ → $HOST:$REMOTE_DATA/"
  ssh "$HOST" "make -C '$DIR' -s status >/dev/null 2>&1; docker compose --project-directory '$DIR' -f '$DIR/docker-compose.yml' stop backend || true"
  rsync -a --delete "${EXCLUDES[@]}" "$LOCAL_DATA/" "$HOST:$REMOTE_DATA/"
  ssh "$HOST" "docker compose --project-directory '$DIR' -f '$DIR/docker-compose.yml' start backend || make -C '$DIR' up"
  echo "==> upload-db done"
else
  echo "==> download-db: $HOST:$REMOTE_DATA/ → $LOCAL_DATA/"
  # Prefer remote pull while stopped for consistency; if instance down, still rsync.
  ssh "$HOST" "docker compose --project-directory '$DIR' -f '$DIR/docker-compose.yml' stop backend 2>/dev/null || true"
  rsync -a --delete "${EXCLUDES[@]}" "$HOST:$REMOTE_DATA/" "$LOCAL_DATA/"
  ssh "$HOST" "docker compose --project-directory '$DIR' -f '$DIR/docker-compose.yml' start backend 2>/dev/null || true"
  echo "==> download-db done"
fi
