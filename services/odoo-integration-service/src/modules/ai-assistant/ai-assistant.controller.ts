import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IdentityGuard } from '../../common/guards/identity.guard.js';
import { AiAssistantService } from './ai-assistant.service.js';
import type {
  EmailDraftInput,
  ScoreDealInput,
  SummarizeTimelineInput,
} from './ai-assistant.types.js';

@ApiTags('AI Assistant')
@UseGuards(IdentityGuard)
@ApiHeader({ name: 'x-org-id', required: true })
@Controller('ai')
export class AiAssistantController {
  constructor(private readonly aiAssistant: AiAssistantService) {}

  @Post('email-draft')
  @ApiOperation({ summary: 'Draft a sales email using LLM or template fallback' })
  draftEmail(@Body() body: EmailDraftInput) {
    if (!body?.context || typeof body.context !== 'string') {
      throw new BadRequestException('context is required');
    }
    return this.aiAssistant.draftEmail(body);
  }

  @Post('summarize-timeline')
  @ApiOperation({ summary: 'Summarize CRM timeline interactions and sentiment' })
  summarizeTimeline(@Body() body: SummarizeTimelineInput) {
    if (!Array.isArray(body?.entries)) {
      throw new BadRequestException('entries array is required');
    }
    return this.aiAssistant.summarizeTimeline(body);
  }

  @Post('score-deal')
  @ApiOperation({ summary: 'Compute explainable deal win-probability score and next actions' })
  scoreDeal(@Body() body: ScoreDealInput) {
    return this.aiAssistant.scoreDeal(body || {});
  }
}
