CREATE TABLE IF NOT EXISTS "AuditEvent" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "entityId" TEXT,
  "before" JSONB,
  "after" JSONB,
  "ipAddress" TEXT,
  "requestId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AuditEvent_orgId_createdAt_idx" ON "AuditEvent"("orgId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditEvent_orgId_entity_entityId_idx" ON "AuditEvent"("orgId", "entity", "entityId");
CREATE INDEX IF NOT EXISTS "AuditEvent_orgId_actorUserId_idx" ON "AuditEvent"("orgId", "actorUserId");

CREATE TABLE IF NOT EXISTS "FieldPermission" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "fieldKey" TEXT NOT NULL,
  "canRead" BOOLEAN NOT NULL DEFAULT true,
  "canWrite" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FieldPermission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FieldPermission_orgId_role_entity_fieldKey_key"
  ON "FieldPermission"("orgId", "role", "entity", "fieldKey");
CREATE INDEX IF NOT EXISTS "FieldPermission_orgId_entity_role_idx"
  ON "FieldPermission"("orgId", "entity", "role");

CREATE TABLE IF NOT EXISTS "AssignmentRule" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "entity" TEXT NOT NULL DEFAULT 'lead',
  "strategy" TEXT NOT NULL DEFAULT 'round_robin',
  "criteria" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "assigneeUserIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "lastAssignedIndex" INTEGER NOT NULL DEFAULT -1,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AssignmentRule_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AssignmentRule_orgId_entity_isActive_priority_idx"
  ON "AssignmentRule"("orgId", "entity", "isActive", "priority");
