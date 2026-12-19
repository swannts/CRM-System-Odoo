import { randomUUID } from "node:crypto";
import { config } from "../../config/env.js";

export interface KumoMtaSendParams {
  fromEmail: string;
  fromName?: string;
  to: string | string[];
  subject: string;
  body: string;
  cc?: string | string[];
  bcc?: string | string[];
  isHtml?: boolean;
}

export interface KumoMtaSendResult {
  id: string;
  successCount?: number;
  failCount?: number;
}

type FetchFn = typeof fetch;

function normalizeAddresses(value?: string | string[]): string[] {
  if (!value) return [];
  const items = Array.isArray(value) ? value : [value];
  return items.map((entry) => entry.trim()).filter(Boolean);
}

/**
 * HTTP Injection client for KumoMTA (`/api/inject/v1`).
 */
export class KumoMtaClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly fetchFn: FetchFn;

  constructor(deps: { baseUrl?: string; apiKey?: string; fetchFn?: FetchFn } = {}) {
    this.baseUrl = (deps.baseUrl ?? config.kumomta.url).replace(/\/+$/, "");
    this.apiKey = deps.apiKey ?? config.kumomta.apiKey;
    this.fetchFn = deps.fetchFn ?? fetch;
  }

  async sendEmail(params: KumoMtaSendParams): Promise<KumoMtaSendResult> {
    const toList = normalizeAddresses(params.to);
    const ccList = normalizeAddresses(params.cc);
    const bccList = normalizeAddresses(params.bcc);
    const allRecipients = [...toList, ...ccList, ...bccList];

    if (allRecipients.length === 0) {
      throw new Error("At least one recipient is required");
    }

    const messageId = `<${randomUUID()}@${params.fromEmail.split("@")[1] || "localhost"}>`;

    const payload: Record<string, unknown> = {
      envelope_sender: params.fromEmail,
      recipients: allRecipients.map((email) => ({ email })),
      content: {
        from: {
          email: params.fromEmail,
          ...(params.fromName ? { name: params.fromName } : {}),
        },
        to: toList.map((email) => ({ email })),
        ...(ccList.length > 0 ? { cc: ccList.map((email) => ({ email })) } : {}),
        subject: params.subject,
        headers: {
          "Message-ID": messageId,
        },
        ...(params.isHtml ? { html_body: params.body } : { text_body: params.body }),
      },
    };

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }

    const response = await this.fetchFn(`${this.baseUrl}/api/inject/v1`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      throw new Error(`KumoMTA injection failed (${response.status}): ${errorText}`);
    }

    const data = (await response.json().catch(() => ({}))) as {
      success_count?: number;
      fail_count?: number;
      failed_recipients?: unknown[];
      errors?: unknown[];
    };

    if ((data.fail_count ?? 0) > 0) {
      throw new Error(
        `KumoMTA rejected ${data.fail_count} recipient(s): ${JSON.stringify(data.errors ?? data.failed_recipients ?? [])}`
      );
    }

    return {
      id: messageId,
      successCount: data.success_count,
      failCount: data.fail_count,
    };
  }
}
