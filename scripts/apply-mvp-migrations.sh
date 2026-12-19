#!/usr/bin/env bash
set -euo pipefail

# Applies all pending MVP SQL migrations idempotently.
# Provide the connection URL for each database you want to migrate.
#
# Example:
#   BOOKING_DATABASE_URL=postgres://... \
#   ORG_DATABASE_URL=postgres://... \
#   REALTIME_DATABASE_URL=postgres://... \
#   ODOO_DATABASE_URL=postgres://... \
#   EMAIL_SYNC_DATABASE_URL=postgres://... \
#   ./scripts/apply-mvp-migrations.sh

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

apply_sql() {
  local name="$1"
  local url="$2"
  local file="$3"

  if [[ -z "${url}" ]]; then
    echo "[skip] ${name}: database URL not set"
    return 0
  fi

  if [[ ! -f "${file}" ]]; then
    echo "[error] ${name}: migration file not found: ${file}" >&2
    exit 1
  fi

  echo "[apply] ${name} <- ${file}"
  psql "${url}" -v ON_ERROR_STOP=1 -f "${file}"
}

apply_sql "booking-service (timezone)" \
  "${BOOKING_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/booking-service/scripts/add-booking-timezone.sql"

apply_sql "organization-service (invitations)" \
  "${ORG_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/organization-service/scripts/add-organization-invitations.sql"

apply_sql "realtime-service (notifications)" \
  "${REALTIME_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/realtime-service/prisma/migrations/20260910000100_persistent_notifications/migration.sql"

apply_sql "odoo-integration-service (OrgOdooConfig)" \
  "${ODOO_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/odoo-integration-service/prisma/migrations/20261219_org_odoo_config/migration.sql"

apply_sql "odoo-integration-service (WorkflowEngine)" \
  "${ODOO_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/odoo-integration-service/prisma/migrations/20261219_workflow_engine/migration.sql"

apply_sql "odoo-integration-service (SavedReports)" \
  "${ODOO_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/odoo-integration-service/prisma/migrations/20261219_saved_reports/migration.sql"

apply_sql "odoo-integration-service (SalesOps)" \
  "${ODOO_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/odoo-integration-service/prisma/migrations/20261219_sales_ops/migration.sql"

apply_sql "odoo-integration-service (CustomFields)" \
  "${ODOO_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/odoo-integration-service/prisma/migrations/20261219_custom_fields/migration.sql"

apply_sql "odoo-integration-service (Governance)" \
  "${ODOO_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/odoo-integration-service/prisma/migrations/20261219_governance/migration.sql"

apply_sql "odoo-integration-service (RevenueOps)" \
  "${ODOO_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/odoo-integration-service/prisma/migrations/20261219_revenue_ops/migration.sql"

apply_sql "email-sync-service (EmailTrackingEvent)" \
  "${EMAIL_SYNC_DATABASE_URL:-}" \
  "${ROOT_DIR}/services/email-sync-service/prisma/migrations/20261219_email_tracking/migration.sql"

echo "Done. Remember to regenerate Prisma clients where schemas changed."
