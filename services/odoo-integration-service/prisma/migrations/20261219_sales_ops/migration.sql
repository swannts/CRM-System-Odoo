CREATE TABLE IF NOT EXISTS "DiscountApproval" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "dealOdooId" INTEGER,
  "dealName" TEXT,
  "requestedBy" TEXT NOT NULL,
  "discountPercent" DOUBLE PRECISION NOT NULL,
  "reason" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "decidedBy" TEXT,
  "decisionNote" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DiscountApproval_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DiscountApproval_orgId_status_idx"
  ON "DiscountApproval"("orgId", "status");
CREATE INDEX IF NOT EXISTS "DiscountApproval_orgId_dealOdooId_idx"
  ON "DiscountApproval"("orgId", "dealOdooId");

CREATE TABLE IF NOT EXISTS "CompetitorTrack" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "website" TEXT,
  "strengths" TEXT,
  "weaknesses" TEXT,
  "dealOdooIds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "winCount" INTEGER NOT NULL DEFAULT 0,
  "lossCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompetitorTrack_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CompetitorTrack_orgId_name_idx"
  ON "CompetitorTrack"("orgId", "name");
