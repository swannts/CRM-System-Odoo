import { Injectable, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../database/prisma/prisma.service.js';

export interface ResolvedOdooConnection {
  orgId: string;
  url: string;
  db: string;
  username: string;
  password: string;
  companyId?: number | null;
  source: 'tenant' | 'shared-fallback';
}

export interface UpsertOrgOdooConfigInput {
  odooUrl: string;
  odooDb: string;
  odooUsername: string;
  odooPassword?: string;
  odooCompanyId?: number | null;
  isActive?: boolean;
}

@Injectable()
export class TenantOdooConfigService {
  private readonly isProduction: boolean;
  private readonly allowSharedFallback: boolean;
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    const nodeEnv =
      this.configService.get<string>('NODE_ENV') || process.env.NODE_ENV || 'development';
    this.isProduction = nodeEnv === 'production';

    const sharedFlag =
      this.configService.get<string>('ODOO_ALLOW_SHARED_FALLBACK') ??
      process.env.ODOO_ALLOW_SHARED_FALLBACK;
    this.allowSharedFallback =
      sharedFlag === undefined ? !this.isProduction : sharedFlag === 'true';

    const rawSecret =
      this.configService.get<string>('TOKEN_ENCRYPTION_KEY') ||
      this.configService.get<string>('ENCRYPTION_KEY') ||
      process.env.TOKEN_ENCRYPTION_KEY ||
      process.env.ENCRYPTION_KEY ||
      'dev-only-insecure-odoo-key-change-me';

    this.encryptionKey = createHash('sha256').update(rawSecret).digest();
  }

  private encryptSecret(plainText: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decryptSecret(payload: string): string {
    const [ivHex, tagHex, dataHex] = payload.split(':');
    if (!ivHex || !tagHex || !dataHex) {
      throw new Error('Malformed encrypted Odoo credential');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  async resolveConnection(orgId?: string): Promise<ResolvedOdooConnection> {
    if (orgId) {
      const record = await this.prisma.orgOdooConfig.findUnique({
        where: { orgId },
      });
      if (record && record.isActive) {
        return {
          orgId,
          url: record.odooUrl.replace(/\/+$/, ''),
          db: record.odooDb,
          username: record.odooUsername,
          password: this.decryptSecret(record.odooPasswordEncrypted),
          companyId: record.odooCompanyId,
          source: 'tenant',
        };
      }
      if (record && !record.isActive) {
        throw new ForbiddenException('Odoo integration is disabled for this organization');
      }
    }

    if (!this.allowSharedFallback) {
      throw new ForbiddenException(
        'No Odoo tenant configuration found for this organization',
      );
    }

    return {
      orgId: orgId || 'shared',
      url: (this.configService.get<string>('ODOO_BASE_URL') || 'http://odoo-demo:8069').replace(
        /\/+$/,
        '',
      ),
      db: this.configService.get<string>('ODOO_DB') || 'demo',
      username: this.configService.get<string>('ODOO_USERNAME') || 'admin',
      password: this.configService.get<string>('ODOO_PASSWORD') || 'admin',
      companyId: null,
      source: 'shared-fallback',
    };
  }

  async getPublicConfig(orgId: string) {
    const record = await this.prisma.orgOdooConfig.findUnique({
      where: { orgId },
      select: {
        id: true,
        orgId: true,
        odooUrl: true,
        odooDb: true,
        odooUsername: true,
        odooCompanyId: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return record;
  }

  async upsertConfig(orgId: string, input: UpsertOrgOdooConfigInput) {
    const existing = await this.prisma.orgOdooConfig.findUnique({
      where: { orgId },
    });

    const passwordEncrypted = input.odooPassword
      ? this.encryptSecret(input.odooPassword)
      : existing?.odooPasswordEncrypted;

    if (!passwordEncrypted) {
      throw new Error('odooPassword is required when creating an organization Odoo mapping');
    }

    const saved = await this.prisma.orgOdooConfig.upsert({
      where: { orgId },
      create: {
        orgId,
        odooUrl: input.odooUrl.trim().replace(/\/+$/, ''),
        odooDb: input.odooDb.trim(),
        odooUsername: input.odooUsername.trim(),
        odooPasswordEncrypted: passwordEncrypted,
        odooCompanyId: input.odooCompanyId ?? null,
        isActive: input.isActive ?? true,
      },
      update: {
        odooUrl: input.odooUrl.trim().replace(/\/+$/, ''),
        odooDb: input.odooDb.trim(),
        odooUsername: input.odooUsername.trim(),
        odooPasswordEncrypted: passwordEncrypted,
        odooCompanyId: input.odooCompanyId !== undefined ? input.odooCompanyId : existing?.odooCompanyId,
        isActive: input.isActive !== undefined ? input.isActive : existing?.isActive ?? true,
      },
      select: {
        id: true,
        orgId: true,
        odooUrl: true,
        odooDb: true,
        odooUsername: true,
        odooCompanyId: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return saved;
  }

  async deleteConfig(orgId: string) {
    await this.prisma.orgOdooConfig.deleteMany({
      where: { orgId },
    });
    return { deleted: true, orgId };
  }
}
