import {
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
import { SalesOpsService } from './sales-ops.service.js';

const APPROVER_ROLES = new Set(['org_owner', 'org_admin', 'org_manager', 'admin_manager']);

@ApiTags('Sales Ops')
@UseGuards(IdentityGuard)
@ApiHeader({ name: 'x-org-id', required: true })
@Controller('sales-ops')
export class SalesOpsController {
  constructor(private readonly salesOps: SalesOpsService) {}

  @Get('approvals')
  @ApiOperation({ summary: 'List discount approval requests' })
  listApprovals(@Req() req: IdentityRequest, @Query('status') status?: string) {
    return this.salesOps.listApprovals(req.identity.orgId, status);
  }

  @Post('approvals')
  @ApiOperation({ summary: 'Create a discount approval request' })
  createApproval(
    @Req() req: IdentityRequest,
    @Body()
    body: {
      dealOdooId?: number;
      dealName?: string;
      discountPercent: number;
      reason?: string;
    },
  ) {
    return this.salesOps.createApproval(req.identity.orgId, req.identity.userId, body);
  }

  @Post('approvals/:id/decision')
  @ApiOperation({ summary: 'Approve or reject a discount approval request' })
  decideApproval(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Body() body: { decision: 'approved' | 'rejected'; decisionNote?: string },
  ) {
    const role = req.identity?.membershipRole;
    if (!role || !APPROVER_ROLES.has(role)) {
      throw new ForbiddenException('Only managers or admins can decide discount approvals');
    }
    return this.salesOps.decideApproval(req.identity.orgId, id, req.identity.userId, body);
  }

  @Get('competitors')
  @ApiOperation({ summary: 'List tracked competitors' })
  listCompetitors(@Req() req: IdentityRequest) {
    return this.salesOps.listCompetitors(req.identity.orgId);
  }

  @Post('competitors')
  @ApiOperation({ summary: 'Create a competitor tracking record' })
  createCompetitor(@Req() req: IdentityRequest, @Body() body: any) {
    return this.salesOps.createCompetitor(req.identity.orgId, body);
  }

  @Put('competitors/:id')
  @ApiOperation({ summary: 'Update a competitor tracking record' })
  updateCompetitor(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.salesOps.updateCompetitor(req.identity.orgId, id, body);
  }

  @Delete('competitors/:id')
  @ApiOperation({ summary: 'Delete a competitor tracking record' })
  removeCompetitor(@Req() req: IdentityRequest, @Param('id') id: string) {
    return this.salesOps.removeCompetitor(req.identity.orgId, id);
  }
}
