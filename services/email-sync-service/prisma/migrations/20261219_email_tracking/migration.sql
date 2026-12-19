CREATE TABLE IF NOT EXISTS "email_tracking_events" (
  "id" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "emailId" TEXT,
  "messageId" TEXT,
  "sequenceActivityId" TEXT,
  "eventType" TEXT NOT NULL,
  "recipient" TEXT,
  "url" TEXT,
  "userAgent" TEXT,
  "ipAddress" TEXT,
  "metadata" JSONB,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "email_tracking_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "email_tracking_events_orgId_eventType_idx"
  ON "email_tracking_events"("orgId", "eventType");
CREATE INDEX IF NOT EXISTS "email_tracking_events_emailId_idx"
  ON "email_tracking_events"("emailId");
CREATE INDEX IF NOT EXISTS "email_tracking_events_messageId_idx"
  ON "email_tracking_events"("messageId");
CREATE INDEX IF NOT EXISTS "email_tracking_events_sequenceActivityId_idx"
  ON "email_tracking_events"("sequenceActivityId");
