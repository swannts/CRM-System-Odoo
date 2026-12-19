import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IdentityGuard } from '../../common/guards/identity.guard.js';
import type { IdentityRequest } from '../../common/interfaces/identity.interface.js';
import { GovernanceService } from './governance.service.js';

const ADMIN_ROLES = new Set(['org_owner', 'org_admin', 'admin_manager']);

@ApiTags('Governance (Audit, FLS, Territories)')
@UseGuards(IdentityGuard)
@ApiHeader({ name: 'x-org-id', required: true })
@Controller('governance')
export class GovernanceController {
  constructor(private readonly governance: GovernanceService) {}

  private assertAdmin(req: IdentityRequest) {
    const role = req.identity?.membershipRole;
    if (!role || !ADMIN_ROLES.has(role)) {
      throw new ForbiddenException('Admin role required for this governance operation');
    }
  }

  // Audit logs
  @Get('audit')
  @ApiOperation({ summary: 'List immutable audit events for the organization' })
  listAudit(
    @Req() req: IdentityRequest,
    @Query('entity') entity?: string,
    @Query('entityId') entityId?: string,
    @Query('actorUserId') actorUserId?: string,
    @Query('limit') limit?: string,
  ) {
    this.assertAdmin(req);
    return this.governance.listAuditLogs(req.identity.orgId, {
      entity,
      entityId,
      actorUserId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('audit')
  @ApiOperation({ summary: 'Record an immutable audit event' })
  recordAudit(@Req() req: IdentityRequest, @Body() body: any) {
    if (!body?.action || !body?.entity) {
      throw new BadRequestException('action and entity are required');
    }
    return this.governance.recordAudit({
      orgId: req.identity.orgId,
      actorUserId: req.identity.userId,
      action: body.action,
      entity: body.entity,
      entityId: body.entityId,
      before: body.before,
      after: body.after,
      ipAddress: req.ip,
      requestId: req.headers['x-request-id'] as string | undefined,
    });
  }

  // Field-level permissions
  @Get('field-permissions')
  @ApiOperation({ summary: 'List field-level permission rules' })
  listFieldPermissions(
    @Req() req: IdentityRequest,
    @Query('role') role?: string,
    @Query('entity') entity?: string,
  ) {
    return this.governance.listFieldPermissions(req.identity.orgId, { role, entity });
  }

  @Put('field-permissions')
  @ApiOperation({ summary: 'Create or update a field-level permission rule' })
  upsertFieldPermission(@Req() req: IdentityRequest, @Body() body: any) {
    this.assertAdmin(req);
    return this.governance.upsertFieldPermission(req.identity.orgId, body);
  }

  @Delete('field-permissions/:id')
  @ApiOperation({ summary: 'Delete a field-level permission rule' })
  removeFieldPermission(@Req() req: IdentityRequest, @Param('id') id: string) {
    this.assertAdmin(req);
    return this.governance.removeFieldPermission(req.identity.orgId, id);
  }

  // Territories & assignment rules
  @Get('assignment-rules')
  @ApiOperation({ summary: 'List territory and round-robin assignment rules' })
  listAssignmentRules(@Req() req: IdentityRequest, @Query('entity') entity?: string) {
    return this.governance.listAssignmentRules(req.identity.orgId, entity);
  }

  @Post('assignment-rules')
  @ApiOperation({ summary: 'Create a territory or round-robin assignment rule' })
  createAssignmentRule(@Req() req: IdentityRequest, @Body() body: any) {
    this.assertAdmin(req);
    return this.governance.createAssignmentRule(req.identity.orgId, body);
  }

  @Put('assignment-rules/:id')
  @ApiOperation({ summary: 'Update an assignment rule' })
  updateAssignmentRule(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    this.assertAdmin(req);
    return this.governance.updateAssignmentRule(req.identity.orgId, id, body);
  }

  @Delete('assignment-rules/:id')
  @ApiOperation({ summary: 'Delete an assignment rule' })
  removeAssignmentRule(@Req() req: IdentityRequest, @Param('id') id: string) {
    this.assertAdmin(req);
    return this.governance.removeAssignmentRule(req.identity.orgId, id);
  }

  @Post('assignment-rules/assign')
  @ApiOperation({ summary: 'Evaluate assignment rules and return the next assignee' })
  assignRecord(
    @Req() req: IdentityRequest,
    @Body() body: { entity?: string; record?: Record<string, any> },
  ) {
    return this.governance.assignRecord(
      req.identity.orgId,
      body?.entity || 'lead',
      body?.record || {},
    );
  }
}
