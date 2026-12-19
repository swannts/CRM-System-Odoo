import { Router } from "express";
import { prisma } from "../../database/prisma/prisma.client.js";
import { config } from "../../config/env.js";
import {
  TRACKING_PIXEL_GIF,
  isSafeHttpUrl,
  normalizeKumoEventType,
} from "../../integrations/email/email-tracking.js";

const router = Router();

// GET /api/v1/email/track/open/:emailId.gif - Open tracking pixel (public)
router.get("/track/open/:emailId.gif", async (req, res) => {
  const emailId = String(req.params.emailId || "").trim();
  const sequenceActivityId =
    typeof req.query.activityId === "string" ? req.query.activityId.trim() : undefined;

  try {
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      select: { id: true, orgId: true, messageId: true },
    });

    if (email) {
      await prisma.emailTrackingEvent.create({
        data: {
          orgId: email.orgId,
          emailId: email.id,
          messageId: email.messageId,
          sequenceActivityId: sequenceActivityId || null,
          eventType: "open",
          userAgent: req.get("user-agent") || null,
          ipAddress: req.ip || null,
        },
      });
    }

    if (sequenceActivityId) {
      await prisma.sequenceActivity
        .updateMany({
          where: { id: sequenceActivityId, openedAt: null },
          data: { openedAt: new Date(), status: "opened" },
        })
        .catch(() => {});
    }
  } catch {
    // Always return the pixel image so email rendering never breaks
  }

  res.set({
    "Content-Type": "image/gif",
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    Pragma: "no-cache",
    Expires: "0",
  });
  return res.status(200).send(TRACKING_PIXEL_GIF);
});

// GET /api/v1/email/track/click/:emailId?url=... - Click redirect tracking (public)
router.get("/track/click/:emailId", async (req, res) => {
  const emailId = String(req.params.emailId || "").trim();
  const targetUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
  const sequenceActivityId =
    typeof req.query.activityId === "string" ? req.query.activityId.trim() : undefined;

  if (!targetUrl || !isSafeHttpUrl(targetUrl)) {
    return res.status(400).json({ success: false, error: "Invalid redirect URL" });
  }

  try {
    const email = await prisma.email.findUnique({
      where: { id: emailId },
      select: { id: true, orgId: true, messageId: true },
    });

    if (email) {
      await prisma.emailTrackingEvent.create({
        data: {
          orgId: email.orgId,
          emailId: email.id,
          messageId: email.messageId,
          sequenceActivityId: sequenceActivityId || null,
          eventType: "click",
          url: targetUrl,
          userAgent: req.get("user-agent") || null,
          ipAddress: req.ip || null,
        },
      });
    }

    if (sequenceActivityId) {
      await prisma.sequenceActivity
        .updateMany({
          where: { id: sequenceActivityId, clickedAt: null },
          data: { clickedAt: new Date(), status: "clicked" },
        })
        .catch(() => {});
    }
  } catch {
    // Still redirect the recipient
  }

  return res.redirect(302, targetUrl);
});

// POST /api/v1/email/webhooks/kumomta - KumoMTA delivery/bounce log webhook
router.post("/webhooks/kumomta", async (req, res, next) => {
  try {
    const expectedSecret = config.kumomta.webhookSecret;
    if (expectedSecret) {
      const provided =
        req.get("x-kumomta-secret") ||
        req.get("authorization")?.replace(/^Bearer\s+/i, "") ||
        "";
      if (provided !== expectedSecret) {
        return res.status(401).json({ success: false, error: "Invalid webhook secret" });
      }
    }

    const events = Array.isArray(req.body) ? req.body : [req.body];
    let recorded = 0;

    for (const raw of events) {
      if (!raw || typeof raw !== "object") continue;
      const eventType = normalizeKumoEventType(raw.type || raw.event_type || raw.kind || "");
      if (!eventType) continue;

      const messageId =
        raw.headers?.["Message-ID"] ||
        raw.headers?.["message-id"] ||
        raw.message_id ||
        raw.id ||
        null;
      const recipient =
        typeof raw.recipient === "string"
          ? raw.recipient
          : Array.isArray(raw.recipients)
            ? raw.recipients[0]
            : null;

      let email = null;
      if (messageId) {
        email = await prisma.email.findFirst({
          where: { messageId: String(messageId) },
          select: { id: true, orgId: true },
        });
      }

      const orgId = email?.orgId || raw.meta?.org_id || raw.orgId || "unknown";
      await prisma.emailTrackingEvent.create({
        data: {
          orgId,
          emailId: email?.id || null,
          messageId: messageId ? String(messageId) : null,
          eventType,
          recipient: recipient ? String(recipient) : null,
          metadata: raw,
          occurredAt: raw.timestamp ? new Date(raw.timestamp) : new Date(),
        },
      });

      // Auto-suppress active sequence enrollments on bounce or complaint
      if ((eventType === "bounce" || eventType === "complaint") && recipient && orgId !== "unknown") {
        const nextStatus = eventType === "complaint" ? "unsubscribed" : "paused";
        await prisma.sequenceEnrollment
          .updateMany({
            where: {
              orgId,
              contactEmail: String(recipient).toLowerCase(),
              status: "active",
            },
            data: {
              status: nextStatus,
              ...(eventType === "complaint" ? { unsubscribedAt: new Date() } : {}),
            },
          })
          .catch(() => {});
      }

      recorded += 1;
    }

    return res.status(200).json({ success: true, recorded });
  } catch (error) {
    return next(error);
  }
});

export default router;
