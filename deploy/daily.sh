#!/usr/bin/env bash
# Daily jobs for the single-VM layout (docs/OPERATOR.md sections 5, 7 and 8.4), run by
# yourtutor-daily.timer as the yourtutor user. Not tested. Each step runs even if an earlier one
# failed, and the script exits 1 at the end if any did, so `systemctl --failed` shows it.
set -uo pipefail

APP_DIR=/srv/yourtutor
BACKUP_DIR="$APP_DIR/backups"
KEEP_DAYS=7
failed=0

step() { echo "== $(date -u +%FT%TZ) $*"; }
fail() { echo "FAILED: $*" >&2; failed=1; }

set -a
. "$APP_DIR/.env"
[ -f "$APP_DIR/backup.env" ] && . "$APP_DIR/backup.env"
set +a

cd "$APP_DIR/apps/api" || exit 1
PY="$APP_DIR/venv/bin/python"

step "guardian reports"
"$PY" -m app.reports weekly || fail "reports"

step "purge idle guests"
"$PY" -m app.retention purge_guests || fail "guest purge"

step "operator check"
"$PY" -m app.operator check || fail "operator check"

step "database backup"
mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/yourtutor-$(date -u +%F).sql.gz"
# pg_dump must be the same major version as the server (postgresql-client-16 for Neon on 16);
# PGSSLMODE comes from the settings file.
if PGPASSWORD="$POSTGRES_PASSWORD" pg_dump --no-owner \
  --host "$POSTGRES_HOST" --port "${POSTGRES_PORT:-5432}" \
  --username "$POSTGRES_USER" "$POSTGRES_DB" | gzip >"$file.tmp"; then
  mv "$file.tmp" "$file"
else
  rm -f "$file.tmp"
  fail "pg_dump"
fi

if [ -f "$file" ] && [ -n "${R2_BACKUP_BUCKET:-}" ]; then
  step "upload backup to the private bucket"
  AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
    AWS_DEFAULT_REGION=auto \
    aws s3 cp "$file" "s3://$R2_BACKUP_BUCKET/db/" --endpoint-url "$R2_ENDPOINT_URL" \
    || fail "backup upload"
else
  echo "no offsite bucket configured (backup.env): the backup stays on this disk only" >&2
fi
find "$BACKUP_DIR" -name 'yourtutor-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
# Old copies in the bucket: set an R2 lifecycle rule (for example delete after 30 days).

step "engine job cleanup"
(cd "${ENGINE_DIR:-/srv/EduVideoEngine}" && pnpm jobs:gc --apply) || fail "jobs:gc"

exit "$failed"
