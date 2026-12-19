CREATE TABLE IF NOT EXISTS "OrgOdooConfig" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "odooUrl" TEXT NOT NULL,
  "odooDb" TEXT NOT NULL,
  "odooUsername" TEXT NOT NULL,
  "odooPasswordEncrypted" TEXT NOT NULL,
  "odooCompanyId" INTEGER,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrgOdooConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "OrgOdooConfig_orgId_key"
  ON "OrgOdooConfig"("orgId");
