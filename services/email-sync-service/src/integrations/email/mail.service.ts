import { randomUUID } from "node:crypto";
import { prisma } from "../../database/prisma/prisma.client.js";
import { config } from "../../config/env.js";
import { KumoMtaClient } from "./kumomta.client.js";
import { injectEmailTracking } from "./email-tracking.js";

const defaultKumoClient = new KumoMtaClient();

/**
 * Outbound email service backed by KumoMTA HTTP injection.
 * Inbound mailbox sync continues to use connected Gmail/Outlook OAuth accounts.
 */
export class MailService {
  constructor(
    private readonly deps: {
      db?: typeof prisma;
      kumomta?: Pick<KumoMtaClient, "sendEmail">;
      defaultFromEmail?: string;
      defaultFromName?: string;
    } = {}
  ) {}

  async sendEmail(params: {
    orgId: string;
    userId: string;
    accountId?: string;
    to: string | string[];
    subject: string;
    body: string;
    cc?: string | string[];
    bcc?: string | string[];
    isHtml?: boolean;
    relatedDealId?: string;
    relatedContactId?: string;
    sequenceActivityId?: string;
  }) {
    const {
      orgId,
      userId,
      accountId,
      to,
      subject,
      body,
      cc,
      bcc,
      isHtml,
      relatedDealId,
      relatedContactId,
      sequenceActivityId,
    } = params;

    const db = this.deps.db ?? prisma;
    const kumoClient = this.deps.kumomta ?? defaultKumoClient;

    let account = null;
    if (accountId) {
      account = await db.emailAccount.findFirst({
        where: { id: accountId, orgId, userId, isConnected: true },
      });
      if (!account) {
        throw new Error("No connected email account found");
      }
    } else {
      account = await db.emailAccount.findFirst({
        where: { orgId, userId, isConnected: true },
        orderBy: { createdAt: "desc" },
      });
    }

    const fromEmail = account?.email ?? this.deps.defaultFromEmail ?? config.kumomta.fromEmail;
    const fromName = account?.email ?? this.deps.defaultFromName ?? config.kumomta.fromName;

    if (!fromEmail) {
      throw new Error("No connected email account or KUMOMTA_FROM_EMAIL configured");
    }

    const trackingId = randomUUID();
    const outgoingBody = isHtml
      ? injectEmailTracking(body, {
          trackingBaseUrl: config.trackingBaseUrl,
          emailId: trackingId,
          sequenceActivityId,
        })
      : body;

    const sendResult = await kumoClient.sendEmail({
      fromEmail,
      fromName,
      to,
      subject,
      body: outgoingBody,
      cc,
      bcc,
      isHtml,
    });

    const messageId = sendResult.id || `sent-${Date.now()}`;
    const toEmails = Array.isArray(to) ? to : [to];
    const ccEmails = cc ? (Array.isArray(cc) ? cc : [cc]) : [];
    const bccEmails = bcc ? (Array.isArray(bcc) ? bcc : [bcc]) : [];

    if (!account) {
      return {
        id: trackingId,
        orgId,
        accountId: null,
        messageId,
        subject,
        fromEmail,
        fromName,
        toEmails,
        ccEmails,
        bccEmails,
        textBody: isHtml ? undefined : body,
        htmlBody: isHtml ? outgoingBody : undefined,
        direction: "outbound",
        sentAt: new Date(),
        receivedAt: new Date(),
        relatedDealId,
        relatedContactId,
      };
    }

    const emailRecord = await db.email.create({
      data: {
        id: trackingId,
        orgId,
        accountId: account.id,
        messageId,
        subject,
        fromEmail,
        fromName,
        toEmails,
        ccEmails,
        bccEmails,
        textBody: isHtml ? undefined : body,
        htmlBody: isHtml ? outgoingBody : undefined,
        direction: "outbound",
        sentAt: new Date(),
        receivedAt: new Date(),
        relatedDealId,
        relatedContactId,
      },
    });

    return emailRecord;
  }
}
