import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { IdentityGuard } from '../../common/guards/identity.guard.js';
import type { IdentityRequest } from '../../common/interfaces/identity.interface.js';
import { ReportsService } from './reports.service.js';
import type { CreateReportInput, UpdateReportInput } from './reports.types.js';

@ApiTags('Reports')
@UseGuards(IdentityGuard)
@ApiHeader({ name: 'x-org-id', required: true })
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'List saved reports for the organization' })
  list(@Req() req: IdentityRequest, @Query('entity') entity?: string) {
    return this.reportsService.list(req.identity.orgId, entity);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a saved report by ID' })
  getById(@Req() req: IdentityRequest, @Param('id') id: string) {
    return this.reportsService.getById(req.identity.orgId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a saved report definition' })
  create(@Req() req: IdentityRequest, @Body() body: CreateReportInput) {
    if (!body?.name || !body?.entity) {
      throw new BadRequestException('name and entity are required');
    }
    return this.reportsService.create(req.identity.orgId, req.identity.userId, body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a saved report definition' })
  update(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Body() body: UpdateReportInput,
  ) {
    return this.reportsService.update(req.identity.orgId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a saved report' })
  remove(@Req() req: IdentityRequest, @Param('id') id: string) {
    return this.reportsService.remove(req.identity.orgId, id);
  }

  @Post(':id/run')
  @ApiOperation({ summary: 'Execute a saved report against Odoo' })
  run(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Body() body: { dateFrom?: string; dateTo?: string; limit?: number } = {},
  ) {
    return this.reportsService.runReport(req.identity.orgId, id, body);
  }

  @Get(':id/export')
  @ApiOperation({ summary: 'Export a saved report as CSV' })
  async exportCsv(
    @Req() req: IdentityRequest,
    @Res() res: Response,
    @Param('id') id: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('limit') limit?: string,
  ) {
    const { filename, csv } = await this.reportsService.exportCsv(req.identity.orgId, id, {
      dateFrom,
      dateTo,
      limit: limit ? Number(limit) : undefined,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csv);
  }
}
