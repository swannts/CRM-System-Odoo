import {
  Body,
  Controller,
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
import { RevenueOpsService } from './revenue-ops.service.js';

const MANAGER_ROLES = new Set(['org_owner', 'org_admin', 'org_manager', 'admin_manager']);

@ApiTags('Revenue Ops (Quotes, Commissions, Forecasting)')
@UseGuards(IdentityGuard)
@ApiHeader({ name: 'x-org-id', required: true })
@Controller('revenue-ops')
export class RevenueOpsController {
  constructor(private readonly revenueOps: RevenueOpsService) {}

  private assertManager(req: IdentityRequest) {
    const role = req.identity?.membershipRole;
    if (!role || !MANAGER_ROLES.has(role)) {
      throw new ForbiddenException('Manager or admin role required');
    }
  }

  // Quotes
  @Get('quotes')
  @ApiOperation({ summary: 'List quotes for the organization' })
  listQuotes(
    @Req() req: IdentityRequest,
    @Query('status') status?: string,
    @Query('dealOdooId') dealOdooId?: string,
  ) {
    return this.revenueOps.listQuotes(req.identity.orgId, {
      status,
      dealOdooId: dealOdooId ? Number(dealOdooId) : undefined,
    });
  }

  @Post('quotes')
  @ApiOperation({ summary: 'Create a quote with automatic totals and discount check' })
  createQuote(@Req() req: IdentityRequest, @Body() body: any) {
    return this.revenueOps.createQuote(req.identity.orgId, req.identity.userId, body);
  }

  @Put('quotes/:id')
  @ApiOperation({ summary: 'Update a quote and recalculate totals' })
  updateQuote(@Req() req: IdentityRequest, @Param('id') id: string, @Body() body: any) {
    return this.revenueOps.updateQuote(req.identity.orgId, id, body);
  }

  // Commissions
  @Get('commission-plans')
  @ApiOperation({ summary: 'List commission plans' })
  listCommissionPlans(@Req() req: IdentityRequest) {
    return this.revenueOps.listCommissionPlans(req.identity.orgId);
  }

  @Post('commission-plans')
  @ApiOperation({ summary: 'Create a commission plan' })
  createCommissionPlan(@Req() req: IdentityRequest, @Body() body: any) {
    this.assertManager(req);
    return this.revenueOps.createCommissionPlan(req.identity.orgId, body);
  }

  @Post('commissions/calculate')
  @ApiOperation({ summary: 'Calculate and accrue a commission entry for a deal' })
  calculateCommission(@Req() req: IdentityRequest, @Body() body: any) {
    return this.revenueOps.calculateCommission(req.identity.orgId, body);
  }

  @Get('commissions')
  @ApiOperation({ summary: 'List accrued/approved/paid commission entries' })
  listCommissions(
    @Req() req: IdentityRequest,
    @Query('repUserId') repUserId?: string,
    @Query('period') period?: string,
    @Query('status') status?: string,
  ) {
    return this.revenueOps.listCommissions(req.identity.orgId, { repUserId, period, status });
  }

  @Post('commissions/:id/status')
  @ApiOperation({ summary: 'Update commission payout status' })
  updateCommissionStatus(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Body() body: { status: 'accrued' | 'approved' | 'paid' },
  ) {
    this.assertManager(req);
    return this.revenueOps.updateCommissionStatus(req.identity.orgId, id, body?.status);
  }

  // Quotas & Forecast
  @Get('quotas')
  @ApiOperation({ summary: 'List sales quotas' })
  listQuotas(@Req() req: IdentityRequest, @Query('period') period?: string) {
    return this.revenueOps.listQuotas(req.identity.orgId, period);
  }

  @Put('quotas')
  @ApiOperation({ summary: 'Create or update a rep sales quota' })
  upsertQuota(@Req() req: IdentityRequest, @Body() body: any) {
    this.assertManager(req);
    return this.revenueOps.upsertQuota(req.identity.orgId, body);
  }

  @Get('forecast')
  @ApiOperation({ summary: 'Get weighted forecast rollup and quota attainment' })
  getForecast(@Req() req: IdentityRequest, @Query('period') period?: string) {
    return this.revenueOps.getForecastRollup(req.identity.orgId, period);
  }
}
