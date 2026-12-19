import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IdentityGuard } from '../../common/guards/identity.guard.js';
import type { IdentityRequest } from '../../common/interfaces/identity.interface.js';
import {
  TenantOdooConfigService,
  type UpsertOrgOdooConfigInput,
} from './tenant-odoo-config.service.js';

const ADMIN_ROLES = new Set(['org_owner', 'org_admin', 'admin_manager']);

@ApiTags('Odoo Tenant Config')
@UseGuards(IdentityGuard)
@ApiHeader({ name: 'x-org-id', required: true })
@Controller('odoo/config')
export class TenantOdooConfigController {
  constructor(private readonly tenantOdooConfig: TenantOdooConfigService) {}

  private assertAdmin(req: IdentityRequest) {
    const role = req.identity?.membershipRole;
    if (!role || !ADMIN_ROLES.has(role)) {
      throw new ForbiddenException('Only organization admins can manage Odoo tenant mapping');
    }
  }

  @Get()
  @ApiOperation({ summary: 'Get the current organization Odoo tenant mapping' })
  async getConfig(@Req() req: IdentityRequest) {
    const config = await this.tenantOdooConfig.getPublicConfig(req.identity.orgId);
    return { configured: Boolean(config), data: config };
  }

  @Put()
  @ApiOperation({ summary: 'Create or update the organization Odoo tenant mapping' })
  async upsertConfig(
    @Req() req: IdentityRequest,
    @Body() body: UpsertOrgOdooConfigInput,
  ) {
    this.assertAdmin(req);
    if (!body?.odooUrl || !body?.odooDb || !body?.odooUsername) {
      throw new BadRequestException('odooUrl, odooDb, and odooUsername are required');
    }
    const saved = await this.tenantOdooConfig.upsertConfig(req.identity.orgId, body);
    return { configured: true, data: saved };
  }

  @Delete()
  @ApiOperation({ summary: 'Remove the organization Odoo tenant mapping' })
  async deleteConfig(@Req() req: IdentityRequest) {
    this.assertAdmin(req);
    return this.tenantOdooConfig.deleteConfig(req.identity.orgId);
  }
}
