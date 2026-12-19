import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service.js';

export interface AssignmentCriterion {
  field: string;
  operator: 'eq' | 'neq' | 'contains' | 'in';
  value: unknown;
}

@Injectable()
export class GovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  // Audit Log
  recordAudit(input: {
    orgId: string;
    actorUserId: string;
    action: string;
    entity: string;
    entityId?: string;
    before?: unknown;
    after?: unknown;
    ipAddress?: string;
    requestId?: string;
  }) {
    return this.prisma.auditEvent.create({
      data: {
        orgId: input.orgId,
        actorUserId: input.actorUserId,
        action: input.action.trim(),
        entity: input.entity.trim(),
        entityId: input.entityId ?? null,
        before: (input.before as any) ?? undefined,
        after: (input.after as any) ?? undefined,
        ipAddress: input.ipAddress ?? null,
        requestId: input.requestId ?? null,
      },
    });
  }

  listAuditLogs(
    orgId: string,
    filters: { entity?: string; entityId?: string; actorUserId?: string; limit?: number } = {},
  ) {
    return this.prisma.auditEvent.findMany({
      where: {
        orgId,
        ...(filters.entity ? { entity: filters.entity } : {}),
        ...(filters.entityId ? { entityId: filters.entityId } : {}),
        ...(filters.actorUserId ? { actorUserId: filters.actorUserId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, filters.limit ?? 100), 500),
    });
  }

  // Field-Level Permissions (FLS)
  listFieldPermissions(orgId: string, filters: { role?: string; entity?: string } = {}) {
    return this.prisma.fieldPermission.findMany({
      where: {
        orgId,
        ...(filters.role ? { role: filters.role } : {}),
        ...(filters.entity ? { entity: filters.entity } : {}),
      },
      orderBy: [{ entity: 'asc' }, { role: 'asc' }, { fieldKey: 'asc' }],
    });
  }

  upsertFieldPermission(
    orgId: string,
    input: {
      role: string;
      entity: string;
      fieldKey: string;
      canRead?: boolean;
      canWrite?: boolean;
    },
  ) {
    if (!input.role || !input.entity || !input.fieldKey) {
      throw new BadRequestException('role, entity, and fieldKey are required');
    }
    return this.prisma.fieldPermission.upsert({
      where: {
        orgId_role_entity_fieldKey: {
          orgId,
          role: input.role.trim(),
          entity: input.entity.trim(),
          fieldKey: input.fieldKey.trim(),
        },
      },
      create: {
        orgId,
        role: input.role.trim(),
        entity: input.entity.trim(),
        fieldKey: input.fieldKey.trim(),
        canRead: input.canRead ?? true,
        canWrite: input.canWrite ?? true,
      },
      update: {
        ...(input.canRead !== undefined ? { canRead: input.canRead } : {}),
        ...(input.canWrite !== undefined ? { canWrite: input.canWrite } : {}),
      },
    });
  }

  async removeFieldPermission(orgId: string, id: string) {
    const existing = await this.prisma.fieldPermission.findFirst({ where: { id, orgId } });
    if (!existing) {
      throw new NotFoundException('Field permission rule not found');
    }
    await this.prisma.fieldPermission.delete({ where: { id } });
    return { deleted: true, id };
  }

  async filterReadableFields(
    orgId: string,
    role: string,
    entity: string,
    record: Record<string, any>,
  ) {
    const rules = await this.prisma.fieldPermission.findMany({
      where: { orgId, role, entity, canRead: false },
    });
    if (rules.length === 0) return record;
    const denied = new Set(rules.map((r) => r.fieldKey));
    const filtered: Record<string, any> = {};
    for (const [key, value] of Object.entries(record)) {
      if (!denied.has(key)) filtered[key] = value;
    }
    return filtered;
  }

  // Territories & Lead Assignment Rules
  listAssignmentRules(orgId: string, entity?: string) {
    return this.prisma.assignmentRule.findMany({
      where: { orgId, ...(entity ? { entity } : {}) },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
  }

  createAssignmentRule(
    orgId: string,
    input: {
      name: string;
      entity?: string;
      strategy?: 'round_robin' | 'territory';
      criteria?: AssignmentCriterion[];
      assigneeUserIds: string[];
      isActive?: boolean;
      priority?: number;
    },
  ) {
    if (!input.name?.trim() || !Array.isArray(input.assigneeUserIds) || input.assigneeUserIds.length === 0) {
      throw new BadRequestException('name and non-empty assigneeUserIds are required');
    }
    return this.prisma.assignmentRule.create({
      data: {
        orgId,
        name: input.name.trim(),
        entity: input.entity?.trim() || 'lead',
        strategy: input.strategy || 'round_robin',
        criteria: (input.criteria || []) as any,
        assigneeUserIds: input.assigneeUserIds,
        isActive: input.isActive ?? true,
        priority: input.priority ?? 0,
      },
    });
  }

  async updateAssignmentRule(
    orgId: string,
    id: string,
    input: Partial<{
      name: string;
      entity: string;
      strategy: 'round_robin' | 'territory';
      criteria: AssignmentCriterion[];
      assigneeUserIds: string[];
      isActive: boolean;
      priority: number;
    }>,
  ) {
    const existing = await this.prisma.assignmentRule.findFirst({ where: { id, orgId } });
    if (!existing) {
      throw new NotFoundException('Assignment rule not found');
    }
    return this.prisma.assignmentRule.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.entity !== undefined ? { entity: input.entity.trim() } : {}),
        ...(input.strategy !== undefined ? { strategy: input.strategy } : {}),
        ...(input.criteria !== undefined ? { criteria: input.criteria as any } : {}),
        ...(input.assigneeUserIds !== undefined ? { assigneeUserIds: input.assigneeUserIds } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
      },
    });
  }

  async removeAssignmentRule(orgId: string, id: string) {
    const existing = await this.prisma.assignmentRule.findFirst({ where: { id, orgId } });
    if (!existing) {
      throw new NotFoundException('Assignment rule not found');
    }
    await this.prisma.assignmentRule.delete({ where: { id } });
    return { deleted: true, id };
  }

  private matchesCriteria(record: Record<string, any>, criteria: AssignmentCriterion[]): boolean {
    if (!Array.isArray(criteria) || criteria.length === 0) return true;
    return criteria.every((c) => {
      const actual = record?.[c.field];
      switch (c.operator) {
        case 'eq':
          return actual === c.value;
        case 'neq':
          return actual !== c.value;
        case 'contains':
          return (
            typeof actual === 'string' &&
            typeof c.value === 'string' &&
            actual.toLowerCase().includes(c.value.toLowerCase())
          );
        case 'in':
          return Array.isArray(c.value) ? c.value.includes(actual) : false;
        default:
          return false;
      }
    });
  }

  async assignRecord(orgId: string, entity: string, record: Record<string, any>) {
    const rules = await this.prisma.assignmentRule.findMany({
      where: { orgId, entity, isActive: true },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });

    for (const rule of rules) {
      if (!rule.assigneeUserIds.length) continue;
      const criteria = Array.isArray(rule.criteria)
        ? (rule.criteria as unknown as AssignmentCriterion[])
        : [];
      if (!this.matchesCriteria(record, criteria)) continue;

      const nextIndex = (rule.lastAssignedIndex + 1) % rule.assigneeUserIds.length;
      const assigneeUserId = rule.assigneeUserIds[nextIndex];

      await this.prisma.assignmentRule.update({
        where: { id: rule.id },
        data: { lastAssignedIndex: nextIndex },
      });

      return {
        assigned: true,
        ruleId: rule.id,
        ruleName: rule.name,
        strategy: rule.strategy,
        assigneeUserId,
      };
    }

    return { assigned: false, assigneeUserId: null };
  }
}
