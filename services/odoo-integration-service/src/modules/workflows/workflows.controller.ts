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
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IdentityGuard } from '../../common/guards/identity.guard.js';
import type { IdentityRequest } from '../../common/interfaces/identity.interface.js';
import { WorkflowsService } from './workflows.service.js';
import {
  SUPPORTED_WORKFLOW_TOPICS,
  type CreateWorkflowInput,
  type UpdateWorkflowInput,
} from './workflows.types.js';

@ApiTags('Workflows')
@UseGuards(IdentityGuard)
@ApiHeader({ name: 'x-org-id', required: true })
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly workflowsService: WorkflowsService) {}

  @Get('triggers')
  @ApiOperation({ summary: 'List supported workflow trigger events' })
  listTriggers() {
    return { triggers: SUPPORTED_WORKFLOW_TOPICS };
  }

  @Get()
  @ApiOperation({ summary: 'List workflow automation rules for the organization' })
  list(@Req() req: IdentityRequest, @Query('triggerEvent') triggerEvent?: string) {
    return this.workflowsService.list(req.identity.orgId, triggerEvent);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a workflow rule by ID' })
  getById(@Req() req: IdentityRequest, @Param('id') id: string) {
    return this.workflowsService.getById(req.identity.orgId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a workflow automation rule' })
  create(@Req() req: IdentityRequest, @Body() body: CreateWorkflowInput) {
    if (!body?.name || !body?.triggerEvent) {
      throw new BadRequestException('name and triggerEvent are required');
    }
    return this.workflowsService.create(req.identity.orgId, req.identity.userId, body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a workflow automation rule' })
  update(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Body() body: UpdateWorkflowInput,
  ) {
    return this.workflowsService.update(req.identity.orgId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a workflow automation rule' })
  remove(@Req() req: IdentityRequest, @Param('id') id: string) {
    return this.workflowsService.remove(req.identity.orgId, id);
  }

  @Get(':id/logs')
  @ApiOperation({ summary: 'List execution logs for a workflow rule' })
  listLogs(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    return this.workflowsService.listLogs(
      req.identity.orgId,
      id,
      limit ? Number(limit) : 50,
    );
  }

  @Post('trigger')
  @ApiOperation({ summary: 'Manually trigger workflows matching an event payload' })
  trigger(
    @Req() req: IdentityRequest,
    @Body() body: { triggerEvent: string; payload?: Record<string, any> },
  ) {
    if (!body?.triggerEvent) {
      throw new BadRequestException('triggerEvent is required');
    }
    return this.workflowsService.executeEvent(
      req.identity.orgId,
      body.triggerEvent,
      body.payload || {},
    );
  }
}
