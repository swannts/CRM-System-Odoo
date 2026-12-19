import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connectKafkaProducerWithRetry } from '@mymanager/node-service-kit';
import axios from 'axios';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { TenantOdooConfigService } from '../odoo-base/tenant-odoo-config.service.js';

@Injectable()
export class CrmActivityReminderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CrmActivityReminderService.name);
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private producer: any = null;
  private readonly sentKeys = new Set<string>();
  private readonly intervalMs = Math.max(
    30_000,
    Number(process.env.CRM_ACTIVITY_REMINDER_INTERVAL_MS || 300_000),
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantConfigService: TenantOdooConfigService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    if (process.env.CRM_ACTIVITY_REMINDERS_ENABLED === 'false') {
      this.logger.log('CRM activity reminders disabled via CRM_ACTIVITY_REMINDERS_ENABLED=false');
      return;
    }
    this.timer = setInterval(() => {
      void this.dispatchDueActivityReminders();
    }, this.intervalMs);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async getProducer() {
    if (this.producer) return this.producer;
    const brokers =
      this.configService.get<string>('KAFKA_BROKERS') || process.env.KAFKA_BROKERS;
    if (!brokers) return null;
    this.producer = await connectKafkaProducerWithRetry(
      { clientId: 'odoo-integration-service', brokers, logger: this.logger },
      { maxDelayMs: 5_000 },
    );
    return this.producer;
  }

  private async jsonRpcCall(
    url: string,
    service: 'common' | 'object',
    method: string,
    args: any[],
  ) {
    const response = await axios.post(
      `${url}/jsonrpc`,
      {
        jsonrpc: '2.0',
        method: 'call',
        params: { service, method, args },
        id: Math.floor(Math.random() * 1_000_000),
      },
      { headers: { 'Content-Type': 'application/json' }, timeout: 10_000 },
    );
    if (response.data?.error) {
      throw new Error(response.data.error.message || 'Odoo JSON-RPC Error');
    }
    return response.data?.result;
  }

  async dispatchDueActivityReminders(now = new Date()): Promise<number> {
    if (this.isRunning) return 0;
    this.isRunning = true;
    try {
      const producer = await this.getProducer().catch((err) => {
        this.logger.warn(
          `Kafka producer unavailable for CRM activity reminders: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      });
      if (!producer?.send) return 0;

      const configs = await this.prisma.orgOdooConfig.findMany({
        where: { isActive: true },
        select: { orgId: true },
      });

      const today = now.toISOString().slice(0, 10);
      let dispatched = 0;

      for (const { orgId } of configs) {
        try {
          const conn = await this.tenantConfigService.resolveConnection(orgId);
          if (conn.url.includes('odoo-demo') || conn.url.includes('localhost')) {
            continue;
          }
          const uid = await this.jsonRpcCall(conn.url, 'common', 'authenticate', [
            conn.db,
            conn.username,
            conn.password,
            {},
          ]);
          if (!uid || typeof uid !== 'number') continue;

          const activities: any[] =
            (await this.jsonRpcCall(conn.url, 'object', 'execute_kw', [
              conn.db,
              uid,
              conn.password,
              'mail.activity',
              'search_read',
              [
                [
                  ['res_model', '=', 'crm.lead'],
                  ['date_deadline', '<=', today],
                ],
              ],
              {
                fields: ['id', 'summary', 'note', 'date_deadline', 'user_id', 'res_id'],
                limit: 100,
              },
            ])) || [];

          for (const activity of activities) {
            const key = `${orgId}:${activity.id}:${activity.date_deadline || today}`;
            if (this.sentKeys.has(key)) continue;

            const userId = Array.isArray(activity.user_id)
              ? String(activity.user_id[0])
              : String(activity.user_id || '');
            if (!userId) continue;

            await producer.send({
              topic: 'crm.activity.reminder',
              messages: [
                {
                  key: `${orgId}:${activity.id}`,
                  value: JSON.stringify({
                    org_id: orgId,
                    assignee_user_id: userId,
                    activity_id: String(activity.id),
                    due_at: activity.date_deadline || today,
                    title: activity.summary || 'CRM activity reminder',
                    body: `Activity due (${activity.date_deadline || today}): ${activity.summary || 'Follow up'}`,
                    lead_id: activity.res_id,
                  }),
                },
              ],
            });
            this.sentKeys.add(key);
            dispatched += 1;
          }
        } catch (err) {
          this.logger.warn(
            `Failed checking CRM activities for org ${orgId}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      if (this.sentKeys.size > 10_000) {
        this.sentKeys.clear();
      }
      return dispatched;
    } finally {
      this.isRunning = false;
    }
  }
}
