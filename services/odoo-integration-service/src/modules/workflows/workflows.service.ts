import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  connectKafkaProducerWithRetry,
  startKafkaConsumer,
} from '@mymanager/node-service-kit';
import axios from 'axios';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import {
  evaluateConditions,
  interpolateTemplate,
} from './workflows.evaluator.js';
import {
  SUPPORTED_WORKFLOW_TOPICS,
  type CreateWorkflowInput,
  type UpdateWorkflowInput,
  type WorkflowAction,
  type WorkflowActionResult,
  type WorkflowCondition,
} from './workflows.types.js';

@Injectable()
export class WorkflowsService implements OnModuleInit {
  private readonly logger = new Logger(WorkflowsService.name);
  private producer: any = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    if (process.env.WORKFLOW_ENGINE_ENABLED === 'false') {
      this.logger.log('Workflow engine listener disabled via WORKFLOW_ENGINE_ENABLED=false');
      return;
    }
    const brokers =
      this.configService.get<string>('KAFKA_BROKERS') || process.env.KAFKA_BROKERS;
    if (!brokers) {
      this.logger.log('KAFKA_BROKERS unset; workflow engine Kafka listener not started');
      return;
    }

    void startKafkaConsumer({
      clientId: 'odoo-integration-workflow-engine',
      brokers,
      groupId: 'odoo-integration.workflow-engine',
      topics: [...SUPPORTED_WORKFLOW_TOPICS],
      logger: this.logger,
      onMessage: async ({ topic, payload }) => {
        const event = (payload || {}) as Record<string, any>;
        const orgId = event.org_id || event.orgId || event.organizationId;
        if (!orgId || typeof orgId !== 'string') {
          return;
        }
        await this.executeEvent(orgId, topic, event);
      },
    }).catch((err: unknown) => {
      this.logger.error(
        `Workflow engine Kafka consumer failed to start: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  private async getProducer() {
    if (this.producer) return this.producer;
    const brokers =
      this.configService.get<string>('KAFKA_BROKERS') || process.env.KAFKA_BROKERS;
    if (!brokers) return null;
    this.producer = await connectKafkaProducerWithRetry(
      { clientId: 'odoo-integration-workflow-producer', brokers, logger: this.logger },
      { maxDelayMs: 5_000 },
    );
    return this.producer;
  }

  async list(orgId: string, triggerEvent?: string) {
    return this.prisma.workflowRule.findMany({
      where: {
        orgId,
        ...(triggerEvent ? { triggerEvent } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(orgId: string, id: string) {
    const workflow = await this.prisma.workflowRule.findFirst({
      where: { id, orgId },
    });
    if (!workflow) {
      throw new NotFoundException('Workflow rule not found');
    }
    return workflow;
  }

  async create(orgId: string, userId: string, input: CreateWorkflowInput) {
    return this.prisma.workflowRule.create({
      data: {
        orgId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        isActive: input.isActive ?? true,
        triggerEvent: input.triggerEvent.trim(),
        conditions: (input.conditions || []) as any,
        actions: (input.actions || []) as any,
        createdBy: userId,
      },
    });
  }

  async update(orgId: string, id: string, input: UpdateWorkflowInput) {
    await this.getById(orgId, id);
    return this.prisma.workflowRule.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.triggerEvent !== undefined ? { triggerEvent: input.triggerEvent.trim() } : {}),
        ...(input.conditions !== undefined ? { conditions: input.conditions as any } : {}),
        ...(input.actions !== undefined ? { actions: input.actions as any } : {}),
      },
    });
  }

  async remove(orgId: string, id: string) {
    await this.getById(orgId, id);
    await this.prisma.workflowRule.delete({ where: { id } });
    return { deleted: true, id };
  }

  async listLogs(orgId: string, workflowId: string, limit = 50) {
    await this.getById(orgId, workflowId);
    return this.prisma.workflowExecutionLog.findMany({
      where: { orgId, workflowId },
      orderBy: { executedAt: 'desc' },
      take: Math.min(Math.max(1, limit), 200),
    });
  }

  async executeEvent(
    orgId: string,
    triggerEvent: string,
    payload: Record<string, any>,
  ) {
    const rules = await this.prisma.workflowRule.findMany({
      where: { orgId, triggerEvent, isActive: true },
    });

    const summaries: Array<{ workflowId: string; status: string; results: WorkflowActionResult[] }> = [];

    for (const rule of rules) {
      const conditions = Array.isArray(rule.conditions)
        ? (rule.conditions as unknown as WorkflowCondition[])
        : [];
      const actions = Array.isArray(rule.actions)
        ? (rule.actions as unknown as WorkflowAction[])
        : [];

      if (!evaluateConditions(payload, conditions)) {
        continue;
      }

      const results: WorkflowActionResult[] = [];
      let failures = 0;

      for (const action of actions) {
        const result = await this.runAction(orgId, triggerEvent, action, payload);
        results.push(result);
        if (!result.ok) failures += 1;
      }

      const status =
        results.length === 0
          ? 'skipped'
          : failures === 0
            ? 'success'
            : failures === results.length
              ? 'failed'
              : 'partial';

      await this.prisma.workflowExecutionLog.create({
        data: {
          orgId,
          workflowId: rule.id,
          triggerEvent,
          payload: payload as any,
          status,
          results: results as any,
          errorMessage: failures > 0 ? `${failures} action(s) failed` : null,
        },
      });

      await this.prisma.workflowRule.update({
        where: { id: rule.id },
        data: {
          runCount: { increment: 1 },
          lastRunAt: new Date(),
        },
      });

      summaries.push({ workflowId: rule.id, status, results });
    }

    return { triggerEvent, matchedRules: summaries.length, executions: summaries };
  }

  private async runAction(
    orgId: string,
    triggerEvent: string,
    action: WorkflowAction,
    payload: Record<string, any>,
  ): Promise<WorkflowActionResult> {
    try {
      const cfg = action.config || {};

      if (action.type === 'webhook') {
        const url = interpolateTemplate(String(cfg.url || ''), payload);
        if (!/^https?:\/\//i.test(url)) {
          throw new Error('Webhook action requires a valid http(s) URL');
        }
        const method = String(cfg.method || 'POST').toUpperCase();
        const res = await axios.request({
          url,
          method,
          data: { orgId, triggerEvent, payload, ...(cfg.body || {}) },
          headers: cfg.headers || { 'Content-Type': 'application/json' },
          timeout: 10_000,
        });
        return { type: action.type, ok: true, detail: { status: res.status } };
      }

      if (action.type === 'send_email') {
        const emailServiceUrl = (
          this.configService.get<string>('EMAIL_SYNC_SERVICE_URL') ||
          process.env.EMAIL_SYNC_SERVICE_URL ||
          'http://email-sync-service:7160'
        ).replace(/\/+$/, '');
        const to = interpolateTemplate(String(cfg.to || ''), payload);
        const subject = interpolateTemplate(String(cfg.subject || 'Workflow Notification'), payload);
        const body = interpolateTemplate(String(cfg.body || ''), payload);
        if (!to) {
          throw new Error('send_email action requires a recipient');
        }
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-org-id': orgId,
        };
        if (process.env.INTERNAL_SERVICE_TOKEN) {
          headers.Authorization = `Bearer ${process.env.INTERNAL_SERVICE_TOKEN}`;
        }
        const res = await axios.post(
          `${emailServiceUrl}/api/v1/email/send`,
          { to, subject, body, isHtml: Boolean(cfg.isHtml) },
          { headers, timeout: 10_000 },
        );
        return { type: action.type, ok: true, detail: { status: res.status } };
      }

      if (action.type === 'emit_event' || action.type === 'send_notification') {
        const producer = await this.getProducer();
        if (!producer?.send) {
          throw new Error('Kafka producer is not configured');
        }
        const topic =
          action.type === 'send_notification'
            ? 'crm.activity.reminder'
            : String(cfg.topic || '').trim();
        if (!topic) {
          throw new Error('emit_event action requires a topic');
        }
        const eventPayload =
          action.type === 'send_notification'
            ? {
                org_id: orgId,
                assignee_user_id: interpolateTemplate(String(cfg.userId || ''), payload),
                activity_id: `wf-${Date.now()}`,
                title: interpolateTemplate(String(cfg.title || 'Workflow alert'), payload),
                body: interpolateTemplate(String(cfg.body || ''), payload),
                due_at: new Date().toISOString(),
              }
            : { org_id: orgId, source_event: triggerEvent, payload, ...(cfg.payload || {}) };

        await producer.send({
          topic,
          messages: [{ key: orgId, value: JSON.stringify(eventPayload) }],
        });
        return { type: action.type, ok: true, detail: { topic } };
      }

      return { type: action.type, ok: false, error: `Unsupported action type: ${action.type}` };
    } catch (err) {
      return {
        type: action.type,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
