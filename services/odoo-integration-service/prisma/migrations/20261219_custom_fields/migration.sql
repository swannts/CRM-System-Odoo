CREATE TABLE IF NOT EXISTS "CustomFieldDefinition" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "fieldKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "fieldType" TEXT NOT NULL,
  "options" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "isRequired" BOOLEAN NOT NULL DEFAULT false,
  "defaultValue" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomFieldDefinition_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CustomFieldDefinition_orgId_entity_fieldKey_key"
  ON "CustomFieldDefinition"("orgId", "entity", "fieldKey");
CREATE INDEX IF NOT EXISTS "CustomFieldDefinition_orgId_entity_idx"
  ON "CustomFieldDefinition"("orgId", "entity");

CREATE TABLE IF NOT EXISTS "CustomFieldValue" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "definitionId" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "recordId" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomFieldValue_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomFieldValue_definitionId_fkey"
    FOREIGN KEY ("definitionId") REFERENCES "CustomFieldDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "CustomFieldValue_orgId_definitionId_recordId_key"
  ON "CustomFieldValue"("orgId", "definitionId", "recordId");
CREATE INDEX IF NOT EXISTS "CustomFieldValue_orgId_entity_recordId_idx"
  ON "CustomFieldValue"("orgId", "entity", "recordId");
