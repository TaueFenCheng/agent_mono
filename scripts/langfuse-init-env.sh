#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/infra/langfuse/.env"

if [[ -f "$ENV_FILE" ]]; then
  echo "[langfuse] infra/langfuse/.env already exists; leaving it untouched."
  exit 0
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "[langfuse] openssl is required to generate secrets." >&2
  exit 1
fi

PG="$(openssl rand -hex 16)"
MINIO="$(openssl rand -hex 16)"
SALT="$(openssl rand -hex 16)"
ENCRYPTION_KEY="$(openssl rand -hex 32)"
NEXTAUTH_SECRET="$(openssl rand -hex 32)"
CLICKHOUSE="$(openssl rand -hex 16)"
REDIS="$(openssl rand -hex 16)"

cat > "$ENV_FILE" <<ENV
LANGFUSE_IMAGE_TAG=4
NEXTAUTH_URL=http://localhost:3001

DATABASE_URL=postgresql://postgres:${PG}@postgres:5432/postgres
POSTGRES_USER=postgres
POSTGRES_DB=postgres
POSTGRES_PASSWORD=${PG}

SALT=${SALT}
ENCRYPTION_KEY=${ENCRYPTION_KEY}
NEXTAUTH_SECRET=${NEXTAUTH_SECRET}

CLICKHOUSE_USER=clickhouse
CLICKHOUSE_PASSWORD=${CLICKHOUSE}

REDIS_AUTH=${REDIS}

MINIO_ROOT_USER=minio
MINIO_ROOT_PASSWORD=${MINIO}
LANGFUSE_S3_EVENT_UPLOAD_SECRET_ACCESS_KEY=${MINIO}
LANGFUSE_S3_MEDIA_UPLOAD_SECRET_ACCESS_KEY=${MINIO}
LANGFUSE_S3_BATCH_EXPORT_SECRET_ACCESS_KEY=${MINIO}
LANGFUSE_S3_MEDIA_UPLOAD_ENDPOINT=http://localhost:9090
ENV

chmod 600 "$ENV_FILE"
echo "[langfuse] wrote infra/langfuse/.env"
