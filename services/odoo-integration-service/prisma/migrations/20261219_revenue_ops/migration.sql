CREATE TABLE IF NOT EXISTS "Quote" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "quoteNumber" TEXT NOT NULL,
  "dealOdooId" INTEGER,
  "contactOdooId" INTEGER,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "lineItems" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "taxAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "validUntil" TIMESTAMP(3),
  "notes" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Quote_orgId_quoteNumber_key" ON "Quote"("orgId", "quoteNumber");
CREATE INDEX IF NOT EXISTS "Quote_orgId_status_idx" ON "Quote"("orgId", "status");
CREATE INDEX IF NOT EXISTS "Quote_orgId_dealOdooId_idx" ON "Quote"("orgId", "dealOdooId");

CREATE TABLE IF NOT EXISTS "CommissionPlan" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "ratePercent" DOUBLE PRECISION NOT NULL DEFAULT 10,
  "tiers" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommissionPlan_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CommissionPlan_orgId_isActive_idx" ON "CommissionPlan"("orgId", "isActive");

CREATE TABLE IF NOT EXISTS "CommissionEntry" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "repUserId" TEXT NOT NULL,
  "dealOdooId" INTEGER,
  "quoteId" TEXT,
  "dealAmount" DOUBLE PRECISION NOT NULL,
  "commissionAmount" DOUBLE PRECISION NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "status" TEXT NOT NULL DEFAULT 'accrued',
  "period" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommissionEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommissionEntry_planId_fkey"
    FOREIGN KEY ("planId") REFERENCES "CommissionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "CommissionEntry_orgId_repUserId_period_idx" ON "CommissionEntry"("orgId", "repUserId", "period");
CREATE INDEX IF NOT EXISTS "CommissionEntry_orgId_status_idx" ON "CommissionEntry"("orgId", "status");

CREATE TABLE IF NOT EXISTS "SalesQuota" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "repUserId" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "targetAmount" DOUBLE PRECISION NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "commitAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "bestCaseAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "pipelineAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "closedAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesQuota_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SalesQuota_orgId_repUserId_period_key" ON "SalesQuota"("orgId", "repUserId", "period");
CREATE INDEX IF NOT EXISTS "SalesQuota_orgId_period_idx" ON "SalesQuota"("orgId", "period");
