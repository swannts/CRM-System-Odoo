import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import {
  CUSTOM_FIELD_ENTITIES,
  CUSTOM_FIELD_TYPES,
  normalizeFieldKey,
  type CreateCustomFieldInput,
  type CustomFieldEntity,
  type CustomFieldType,
  type DuplicateCandidate,
  type UpdateCustomFieldInput,
} from './custom-fields.types.js';

@Injectable()
export class CustomFieldsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertEntity(entity: string): CustomFieldEntity {
    if (!(CUSTOM_FIELD_ENTITIES as readonly string[]).includes(entity)) {
      throw new BadRequestException(
        `Invalid entity "${entity}". Allowed: ${CUSTOM_FIELD_ENTITIES.join(', ')}`,
      );
    }
    return entity as CustomFieldEntity;
  }

  private assertFieldType(fieldType: string): CustomFieldType {
    if (!(CUSTOM_FIELD_TYPES as readonly string[]).includes(fieldType)) {
      throw new BadRequestException(
        `Invalid fieldType "${fieldType}". Allowed: ${CUSTOM_FIELD_TYPES.join(', ')}`,
      );
    }
    return fieldType as CustomFieldType;
  }

  private validateValue(
    def: { fieldKey: string; fieldType: string; options: string[]; isRequired: boolean },
    value: unknown,
  ) {
    if (value === null || value === undefined || value === '') {
      if (def.isRequired) {
        throw new BadRequestException(`Custom field "${def.fieldKey}" is required`);
      }
      return;
    }

    switch (def.fieldType) {
      case 'text':
        if (typeof value !== 'string') {
          throw new BadRequestException(`Custom field "${def.fieldKey}" must be a string`);
        }
        break;
      case 'number':
        if (typeof value !== 'number' || Number.isNaN(value)) {
          throw new BadRequestException(`Custom field "${def.fieldKey}" must be a number`);
        }
        break;
      case 'boolean':
        if (typeof value !== 'boolean') {
          throw new BadRequestException(`Custom field "${def.fieldKey}" must be a boolean`);
        }
        break;
      case 'date':
        if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
          throw new BadRequestException(`Custom field "${def.fieldKey}" must be a valid ISO date string`);
        }
        break;
      case 'select':
        if (typeof value !== 'string' || (def.options.length > 0 && !def.options.includes(value))) {
          throw new BadRequestException(
            `Custom field "${def.fieldKey}" must be one of: ${def.options.join(', ')}`,
          );
        }
        break;
      case 'multi_select':
        if (
          !Array.isArray(value) ||
          !value.every((v) => typeof v === 'string' && (def.options.length === 0 || def.options.includes(v)))
        ) {
          throw new BadRequestException(
            `Custom field "${def.fieldKey}" must be an array of allowed options`,
          );
        }
        break;
      default:
        break;
    }
  }

  listDefinitions(orgId: string, entity?: string) {
    return this.prisma.customFieldDefinition.findMany({
      where: {
        orgId,
        ...(entity ? { entity: this.assertEntity(entity) } : {}),
      },
      orderBy: [{ entity: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
    });
  }

  async createDefinition(orgId: string, input: CreateCustomFieldInput) {
    const entity = this.assertEntity(input.entity);
    const fieldType = this.assertFieldType(input.fieldType);
    const fieldKey = normalizeFieldKey(input.fieldKey || input.label || '');
    if (!fieldKey) {
      throw new BadRequestException('A valid fieldKey or label is required');
    }

    const existing = await this.prisma.customFieldDefinition.findFirst({
      where: { orgId, entity, fieldKey },
    });
    if (existing) {
      throw new ConflictException(`Custom field "${fieldKey}" already exists for ${entity}`);
    }

    return this.prisma.customFieldDefinition.create({
      data: {
        orgId,
        entity,
        fieldKey,
        label: input.label.trim(),
        fieldType,
        options: input.options || [],
        isRequired: Boolean(input.isRequired),
        defaultValue: input.defaultValue ?? null,
        sortOrder: input.sortOrder ?? 0,
      },
    });
  }

  async updateDefinition(orgId: string, id: string, input: UpdateCustomFieldInput) {
    const existing = await this.prisma.customFieldDefinition.findFirst({
      where: { id, orgId },
    });
    if (!existing) {
      throw new NotFoundException('Custom field definition not found');
    }
    return this.prisma.customFieldDefinition.update({
      where: { id },
      data: {
        ...(input.label !== undefined ? { label: input.label.trim() } : {}),
        ...(input.options !== undefined ? { options: input.options } : {}),
        ...(input.isRequired !== undefined ? { isRequired: input.isRequired } : {}),
        ...(input.defaultValue !== undefined ? { defaultValue: input.defaultValue } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
  }

  async removeDefinition(orgId: string, id: string) {
    const existing = await this.prisma.customFieldDefinition.findFirst({
      where: { id, orgId },
    });
    if (!existing) {
      throw new NotFoundException('Custom field definition not found');
    }
    await this.prisma.customFieldDefinition.delete({ where: { id } });
    return { deleted: true, id };
  }

  async getRecordValues(orgId: string, entityRaw: string, recordId: string) {
    const entity = this.assertEntity(entityRaw);
    const [definitions, values] = await Promise.all([
      this.prisma.customFieldDefinition.findMany({
        where: { orgId, entity },
        orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
      }),
      this.prisma.customFieldValue.findMany({
        where: { orgId, entity, recordId: String(recordId) },
      }),
    ]);

    const byDefId = new Map(values.map((v) => [v.definitionId, v.value]));
    const data: Record<string, unknown> = {};
    for (const def of definitions) {
      data[def.fieldKey] = byDefId.has(def.id) ? byDefId.get(def.id) : def.defaultValue;
    }

    return { entity, recordId: String(recordId), values: data, definitions };
  }

  async setRecordValues(
    orgId: string,
    entityRaw: string,
    recordId: string,
    values: Record<string, unknown>,
  ) {
    const entity = this.assertEntity(entityRaw);
    const definitions = await this.prisma.customFieldDefinition.findMany({
      where: { orgId, entity },
    });

    const defByKey = new Map(definitions.map((d) => [d.fieldKey, d]));
    const updates: Array<{ definitionId: string; value: unknown }> = [];

    for (const [fieldKey, val] of Object.entries(values || {})) {
      const def = defByKey.get(fieldKey);
      if (!def) {
        throw new BadRequestException(`Unknown custom field "${fieldKey}" for ${entity}`);
      }
      this.validateValue(def, val);
      updates.push({ definitionId: def.id, value: val });
    }

    for (const item of updates) {
      await this.prisma.customFieldValue.upsert({
        where: {
          orgId_definitionId_recordId: {
            orgId,
            definitionId: item.definitionId,
            recordId: String(recordId),
          },
        },
        create: {
          orgId,
          definitionId: item.definitionId,
          entity,
          recordId: String(recordId),
          value: item.value as any,
        },
        update: {
          value: item.value as any,
        },
      });
    }

    return this.getRecordValues(orgId, entity, recordId);
  }

  detectDuplicates(records: DuplicateCandidate[]) {
    const buckets = new Map<string, DuplicateCandidate[]>();
    const add = (key: string, rec: DuplicateCandidate) => {
      const list = buckets.get(key) || [];
      if (!list.some((item) => item.id === rec.id)) {
        list.push(rec);
      }
      buckets.set(key, list);
    };

    for (const rec of records || []) {
      const email = rec.email?.trim().toLowerCase();
      if (email) {
        add(`email:${email}`, rec);
        const domain = email.split('@')[1];
        if (domain && !['gmail.com', 'outlook.com', 'yahoo.com', 'hotmail.com', 'icloud.com'].includes(domain)) {
          add(`domain:${domain}`, rec);
        }
      }
      const phone = rec.phone?.replace(/\D+/g, '');
      if (phone && phone.length >= 7) {
        add(`phone:${phone}`, rec);
      }
      const name = rec.name?.trim().toLowerCase().replace(/\s+/g, ' ');
      if (name && name.length >= 3) {
        add(`name:${name}`, rec);
      }
    }

    const groups = Array.from(buckets.entries())
      .filter(([, list]) => list.length > 1)
      .map(([matchKey, matches]) => {
        const [reason, value] = matchKey.split(':');
        return { reason, value, count: matches.length, matches };
      });

    return {
      totalRecords: (records || []).length,
      duplicateGroups: groups.length,
      groups,
    };
  }
}
