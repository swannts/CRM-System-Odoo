CREATE TABLE IF NOT EXISTS "WorkflowRule" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "triggerEvent" TEXT NOT NULL,
  "conditions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "actions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "runCount" INTEGER NOT NULL DEFAULT 0,
  "lastRunAt" TIMESTAMP(3),
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkflowRule_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "WorkflowRule_orgId_triggerEvent_isActive_idx"
  ON "WorkflowRule"("orgId", "triggerEvent", "isActive");

CREATE TABLE IF NOT EXISTS "WorkflowExecutionLog" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "workflowId" TEXT NOT NULL,
  "triggerEvent" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL,
  "results" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "errorMessage" TEXT,
  "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkflowExecutionLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkflowExecutionLog_workflowId_fkey"
    FOREIGN KEY ("workflowId") REFERENCES "WorkflowRule"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "WorkflowExecutionLog_orgId_workflowId_executedAt_idx"
  ON "WorkflowExecutionLog"("orgId", "workflowId", "executedAt");
