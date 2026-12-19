CREATE TABLE IF NOT EXISTS "SavedReport" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "entity" TEXT NOT NULL,
  "filters" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "fields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "groupBy" TEXT,
  "dateRangeDays" INTEGER DEFAULT 30,
  "currency" TEXT,
  "schedule" TEXT,
  "recipients" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "lastSentAt" TIMESTAMP(3),
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SavedReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SavedReport_orgId_entity_idx"
  ON "SavedReport"("orgId", "entity");
CREATE INDEX IF NOT EXISTS "SavedReport_schedule_idx"
  ON "SavedReport"("schedule");
