import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { TenantOdooConfigService } from '../odoo-base/tenant-odoo-config.service.js';
import {
  REPORT_ENTITY_CONFIG,
  type CreateReportInput,
  type ReportEntity,
  type ReportFilter,
  type UpdateReportInput,
} from './reports.types.js';

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = Array.isArray(value)
    ? value.length === 2 && typeof value[0] === 'number'
      ? String(value[1])
      : value.join('; ')
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

@Injectable()
export class ReportsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReportsService.name);
  private timer: NodeJS.Timeout | null = null;
  private isDispatching = false;
  private readonly digestIntervalMs = Math.max(
    60_000,
    Number(process.env.REPORT_DIGEST_INTERVAL_MS || 15 * 60_000),
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantOdooConfig: TenantOdooConfigService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    if (process.env.REPORT_DIGESTS_ENABLED === 'false') {
      this.logger.log('Report digests disabled via REPORT_DIGESTS_ENABLED=false');
      return;
    }
    this.timer = setInterval(() => {
      void this.dispatchScheduledDigests();
    }, this.digestIntervalMs);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private assertEntity(entity: string): ReportEntity {
    if (!(entity in REPORT_ENTITY_CONFIG)) {
      throw new BadRequestException(
        `Unsupported report entity "${entity}". Allowed: ${Object.keys(REPORT_ENTITY_CONFIG).join(', ')}`,
      );
    }
    return entity as ReportEntity;
  }

  async list(orgId: string, entity?: string) {
    return this.prisma.savedReport.findMany({
      where: {
        orgId,
        ...(entity ? { entity: this.assertEntity(entity) } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(orgId: string, id: string) {
    const report = await this.prisma.savedReport.findFirst({
      where: { id, orgId },
    });
    if (!report) {
      throw new NotFoundException('Saved report not found');
    }
    return report;
  }

  async create(orgId: string, userId: string, input: CreateReportInput) {
    const entity = this.assertEntity(input.entity);
    const defaultFields = REPORT_ENTITY_CONFIG[entity].defaultFields;
    return this.prisma.savedReport.create({
      data: {
        orgId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        entity,
        filters: (input.filters || []) as any,
        fields: input.fields?.length ? input.fields : defaultFields,
        groupBy: input.groupBy?.trim() || null,
        dateRangeDays: input.dateRangeDays ?? 30,
        currency: input.currency?.trim().toUpperCase() || null,
        schedule: input.schedule ?? null,
        recipients: input.recipients || [],
        createdBy: userId,
      },
    });
  }

  async update(orgId: string, id: string, input: UpdateReportInput) {
    await this.getById(orgId, id);
    const entity = input.entity ? this.assertEntity(input.entity) : undefined;
    return this.prisma.savedReport.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
        ...(entity ? { entity } : {}),
        ...(input.filters !== undefined ? { filters: input.filters as any } : {}),
        ...(input.fields !== undefined ? { fields: input.fields } : {}),
        ...(input.groupBy !== undefined ? { groupBy: input.groupBy?.trim() || null } : {}),
        ...(input.dateRangeDays !== undefined ? { dateRangeDays: input.dateRangeDays } : {}),
        ...(input.currency !== undefined ? { currency: input.currency?.trim().toUpperCase() || null } : {}),
        ...(input.schedule !== undefined ? { schedule: input.schedule } : {}),
        ...(input.recipients !== undefined ? { recipients: input.recipients } : {}),
      },
    });
  }

  async remove(orgId: string, id: string) {
    await this.getById(orgId, id);
    await this.prisma.savedReport.delete({ where: { id } });
    return { deleted: true, id };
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

  async runReport(
    orgId: string,
    id: string,
    overrides: { dateFrom?: string; dateTo?: string; limit?: number } = {},
  ) {
    const report = await this.getById(orgId, id);
    const entity = this.assertEntity(report.entity);
    const meta = REPORT_ENTITY_CONFIG[entity];
    const conn = await this.tenantOdooConfig.resolveConnection(orgId);

    const days = Math.max(1, report.dateRangeDays || 30);
    const from =
      overrides.dateFrom ||
      new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const to = overrides.dateTo || new Date().toISOString().slice(0, 10);

    const filters = Array.isArray(report.filters)
      ? (report.filters as unknown as ReportFilter[])
      : [];

    const domain: any[] = [
      ...meta.baseDomain,
      [meta.dateField, '>=', from],
      [meta.dateField, '<=', to],
      ...filters.map((f) => [f.field, f.operator, f.value]),
    ];

    const fields = report.fields?.length ? report.fields : meta.defaultFields;
    const limit = Math.min(Math.max(1, overrides.limit ?? 500), 2000);

    let rows: any[] = [];
    if (!conn.url.includes('odoo-demo') && !conn.url.includes('localhost')) {
      const uid = await this.jsonRpcCall(conn.url, 'common', 'authenticate', [
        conn.db,
        conn.username,
        conn.password,
        {},
      ]);
      if (uid && typeof uid === 'number') {
        const kwargs: Record<string, any> = { fields, limit };
        if (conn.companyId) {
          kwargs.context = {
            allowed_company_ids: [conn.companyId],
            company_id: conn.companyId,
          };
        }
        rows =
          (await this.jsonRpcCall(conn.url, 'object', 'execute_kw', [
            conn.db,
            uid,
            conn.password,
            meta.model,
            'search_read',
            [domain],
            kwargs,
          ])) || [];
      }
    }

    const grouped: Record<string, number> = {};
    if (report.groupBy) {
      for (const row of rows) {
        const raw = row?.[report.groupBy];
        const key = Array.isArray(raw) ? String(raw[1] ?? raw[0]) : String(raw ?? 'Unassigned');
        grouped[key] = (grouped[key] || 0) + 1;
      }
    }

    return {
      reportId: report.id,
      name: report.name,
      entity: report.entity,
      range: { from, to },
      fields,
      totalRows: rows.length,
      rows,
      ...(report.groupBy
        ? {
            groupBy: report.groupBy,
            groups: Object.entries(grouped)
              .sort((a, b) => b[1] - a[1])
              .map(([key, count]) => ({ key, count })),
          }
        : {}),
    };
  }

  async exportCsv(
    orgId: string,
    id: string,
    overrides: { dateFrom?: string; dateTo?: string; limit?: number } = {},
  ) {
    const result = await this.runReport(orgId, id, overrides);
    const header = result.fields.map(escapeCsvCell).join(',');
    const lines = result.rows.map((row) =>
      result.fields.map((field) => escapeCsvCell(row?.[field])).join(','),
    );
    return {
      filename: `${result.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'report'}.csv`,
      csv: [header, ...lines].join('\n'),
    };
  }

  private isDue(schedule: string, lastSentAt: Date | null, now: Date): boolean {
    if (!lastSentAt) return true;
    const elapsedMs = now.getTime() - lastSentAt.getTime();
    if (schedule === 'daily') return elapsedMs >= 24 * 60 * 60 * 1000;
    if (schedule === 'weekly') return elapsedMs >= 7 * 24 * 60 * 60 * 1000;
    if (schedule === 'monthly') return elapsedMs >= 30 * 24 * 60 * 60 * 1000;
    return false;
  }

  async dispatchScheduledDigests(now = new Date()): Promise<number> {
    if (this.isDispatching) return 0;
    this.isDispatching = true;
    try {
      const scheduled = await this.prisma.savedReport.findMany({
        where: { schedule: { in: ['daily', 'weekly', 'monthly'] } },
      });

      const emailServiceUrl = (
        this.configService.get<string>('EMAIL_SYNC_SERVICE_URL') ||
        process.env.EMAIL_SYNC_SERVICE_URL ||
        'http://email-sync-service:7160'
      ).replace(/\/+$/, '');

      let sentCount = 0;
      for (const report of scheduled) {
        if (!report.recipients.length || !report.schedule) continue;
        if (!this.isDue(report.schedule, report.lastSentAt, now)) continue;

        try {
          const result = await this.runReport(report.orgId, report.id, { limit: 100 });
          const summaryHtml = `
            <h2>${report.name}</h2>
            <p>Entity: <strong>${report.entity}</strong> | Range: ${result.range.from} to ${result.range.to}</p>
            <p>Total records: <strong>${result.totalRows}</strong></p>
            ${
              result.groups
                ? `<ul>${result.groups.map((g) => `<li>${g.key}: ${g.count}</li>`).join('')}</ul>`
                : ''
            }
          `;

          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'x-org-id': report.orgId,
          };
          if (process.env.INTERNAL_SERVICE_TOKEN) {
            headers.Authorization = `Bearer ${process.env.INTERNAL_SERVICE_TOKEN}`;
          }

          await axios.post(
            `${emailServiceUrl}/api/v1/email/send`,
            {
              to: report.recipients,
              subject: `[CRM Report] ${report.name} (${result.range.from} - ${result.range.to})`,
              body: summaryHtml,
              isHtml: true,
            },
            { headers, timeout: 10_000 },
          );

          await this.prisma.savedReport.update({
            where: { id: report.id },
            data: { lastSentAt: now },
          });
          sentCount += 1;
        } catch (err) {
          this.logger.warn(
            `Failed sending scheduled report ${report.id}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      return sentCount;
    } finally {
      this.isDispatching = false;
    }
  }
}
