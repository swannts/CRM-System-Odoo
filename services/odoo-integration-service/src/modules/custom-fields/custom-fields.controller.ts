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
import { CustomFieldsService } from './custom-fields.service.js';
import type {
  CreateCustomFieldInput,
  DuplicateCandidate,
  UpdateCustomFieldInput,
} from './custom-fields.types.js';

@ApiTags('Custom Fields & Duplicates')
@UseGuards(IdentityGuard)
@ApiHeader({ name: 'x-org-id', required: true })
@Controller('custom-fields')
export class CustomFieldsController {
  constructor(private readonly customFields: CustomFieldsService) {}

  @Get('definitions')
  @ApiOperation({ summary: 'List custom field definitions' })
  listDefinitions(@Req() req: IdentityRequest, @Query('entity') entity?: string) {
    return this.customFields.listDefinitions(req.identity.orgId, entity);
  }

  @Post('definitions')
  @ApiOperation({ summary: 'Create a custom field definition' })
  createDefinition(@Req() req: IdentityRequest, @Body() body: CreateCustomFieldInput) {
    if (!body?.entity || !body?.label || !body?.fieldType) {
      throw new BadRequestException('entity, label, and fieldType are required');
    }
    return this.customFields.createDefinition(req.identity.orgId, body);
  }

  @Put('definitions/:id')
  @ApiOperation({ summary: 'Update a custom field definition' })
  updateDefinition(
    @Req() req: IdentityRequest,
    @Param('id') id: string,
    @Body() body: UpdateCustomFieldInput,
  ) {
    return this.customFields.updateDefinition(req.identity.orgId, id, body);
  }

  @Delete('definitions/:id')
  @ApiOperation({ summary: 'Delete a custom field definition' })
  removeDefinition(@Req() req: IdentityRequest, @Param('id') id: string) {
    return this.customFields.removeDefinition(req.identity.orgId, id);
  }

  @Get('values/:entity/:recordId')
  @ApiOperation({ summary: 'Get custom field values for a CRM record' })
  getRecordValues(
    @Req() req: IdentityRequest,
    @Param('entity') entity: string,
    @Param('recordId') recordId: string,
  ) {
    return this.customFields.getRecordValues(req.identity.orgId, entity, recordId);
  }

  @Put('values/:entity/:recordId')
  @ApiOperation({ summary: 'Set custom field values for a CRM record' })
  setRecordValues(
    @Req() req: IdentityRequest,
    @Param('entity') entity: string,
    @Param('recordId') recordId: string,
    @Body() body: { values: Record<string, unknown> },
  ) {
    return this.customFields.setRecordValues(
      req.identity.orgId,
      entity,
      recordId,
      body?.values || {},
    );
  }

  @Post('duplicates/detect')
  @ApiOperation({ summary: 'Detect duplicate records by email, domain, phone, or name' })
  detectDuplicates(@Body() body: { records: DuplicateCandidate[] }) {
    if (!Array.isArray(body?.records)) {
      throw new BadRequestException('records array is required');
    }
    return this.customFields.detectDuplicates(body.records);
  }
}
