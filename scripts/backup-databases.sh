#!/usr/bin/env bash
set -euo pipefail

# Creates timestamped compressed PostgreSQL backups for configured MVP services.
# Usage: BACKUP_DIR=./backups ./scripts/backup-databases.sh

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "${BACKUP_DIR}"

backup_db() {
  local name="$1"
  local url="$2"

  if [[ -z "${url}" ]]; then
    echo "[skip] ${name}: database URL not set"
    return 0
  fi

  local out="${BACKUP_DIR}/${name}-${TIMESTAMP}.sql.gz"
  echo "[backup] ${name} -> ${out}"
  pg_dump --no-owner --no-privileges "${url}" | gzip > "${out}"
}

backup_db "organization-service" "${ORG_DATABASE_URL:-}"
backup_db "booking-service" "${BOOKING_DATABASE_URL:-}"
backup_db "realtime-service" "${REALTIME_DATABASE_URL:-}"
backup_db "odoo-integration-service" "${ODOO_DATABASE_URL:-}"
backup_db "email-sync-service" "${EMAIL_SYNC_DATABASE_URL:-}"

echo "Backups complete in ${BACKUP_DIR}"
