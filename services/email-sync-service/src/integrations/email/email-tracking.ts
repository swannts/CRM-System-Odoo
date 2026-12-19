/**
 * 1x1 transparent GIF buffer for email open tracking pixels.
 */
export const TRACKING_PIXEL_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Injects an open-tracking pixel and rewrites http/https anchor hrefs
 * for click tracking when a tracking base URL is configured.
 */
export function injectEmailTracking(
  html: string,
  options: {
    trackingBaseUrl?: string;
    emailId: string;
    sequenceActivityId?: string;
  }
): string {
  const baseUrl = options.trackingBaseUrl?.replace(/\/+$/, "");
  if (!baseUrl) return html;

  const qs = options.sequenceActivityId
    ? `?activityId=${encodeURIComponent(options.sequenceActivityId)}`
    : "";

  const trackedLinks = html.replace(
    /href=(["'])(https?:\/\/[^"']+)\1/gi,
    (_match, quote: string, targetUrl: string) => {
      if (!isSafeHttpUrl(targetUrl)) return _match;
      const activityParam = options.sequenceActivityId
        ? `&activityId=${encodeURIComponent(options.sequenceActivityId)}`
        : "";
      const redirectUrl = `${baseUrl}/api/v1/email/track/click/${encodeURIComponent(options.emailId)}?url=${encodeURIComponent(targetUrl)}${activityParam}`;
      return `href=${quote}${redirectUrl}${quote}`;
    }
  );

  const pixelTag = `<img src="${baseUrl}/api/v1/email/track/open/${encodeURIComponent(options.emailId)}.gif${qs}" width="1" height="1" alt="" style="display:none;border:0;" />`;

  if (/<\/body>/i.test(trackedLinks)) {
    return trackedLinks.replace(/<\/body>/i, `${pixelTag}</body>`);
  }
  return `${trackedLinks}${pixelTag}`;
}

export type KumoWebhookEventType = "delivered" | "bounce" | "complaint" | "deferred";

export function normalizeKumoEventType(rawType: string): KumoWebhookEventType | null {
  const normalized = String(rawType || "").toLowerCase();
  if (normalized === "delivery" || normalized === "delivered") return "delivered";
  if (normalized === "bounce" || normalized === "hard_bounce" || normalized === "soft_bounce" || normalized === "rejection") {
    return "bounce";
  }
  if (normalized === "feedback" || normalized === "complaint" || normalized === "oob") return "complaint";
  if (normalized === "transientfailure" || normalized === "deferred" || normalized === "delay") return "deferred";
  return null;
}
