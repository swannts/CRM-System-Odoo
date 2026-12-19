import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import type {
  EmailDraftInput,
  EmailDraftResult,
  ScoreDealFactor,
  ScoreDealInput,
  ScoreDealResult,
  SummarizeTimelineInput,
  SummarizeTimelineResult,
} from './ai-assistant.types.js';

@Injectable()
export class AiAssistantService {
  private readonly logger = new Logger(AiAssistantService.name);
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey =
      this.configService.get<string>('AI_API_KEY') ||
      process.env.AI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      undefined;
    this.baseUrl = (
      this.configService.get<string>('AI_BASE_URL') ||
      process.env.AI_BASE_URL ||
      'https://api.openai.com/v1'
    ).replace(/\/+$/, '');
    this.model =
      this.configService.get<string>('AI_MODEL') ||
      process.env.AI_MODEL ||
      'gpt-4o-mini';
  }

  private async callChatCompletion(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string | null> {
    if (!this.apiKey) return null;
    try {
      const response = await axios.post(
        `${this.baseUrl}/chat/completions`,
        {
          model: this.model,
          temperature: 0.4,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 15_000,
        },
      );
      const content = response.data?.choices?.[0]?.message?.content;
      return typeof content === 'string' && content.trim() ? content.trim() : null;
    } catch (err) {
      this.logger.warn(
        `LLM request failed; falling back to template output: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  async draftEmail(input: EmailDraftInput): Promise<EmailDraftResult> {
    const tone = input.tone || 'professional';
    const recipient = input.recipientName || 'there';
    const sender = input.senderName || 'Best regards';
    const subject =
      input.subjectHint?.trim() ||
      (input.companyName ? `Following up with ${input.companyName}` : 'Following up');

    const llmOutput = await this.callChatCompletion(
      `You write clear, concise ${tone} B2B sales emails. Return ONLY the email body text without markdown fences or commentary.`,
      `Recipient: ${recipient}${input.companyName ? ` at ${input.companyName}` : ''}\nSubject: ${subject}\nContext: ${input.context}\nSign-off: ${sender}`,
    );

    if (llmOutput) {
      return {
        subject,
        body: llmOutput,
        provider: 'llm',
        model: this.model,
      };
    }

    const greeting = tone === 'friendly' ? `Hi ${recipient},` : `Hello ${recipient},`;
    const body = `${greeting}\n\n${input.context.trim()}\n\nWould you be open to a quick 15-minute chat this week to go over next steps?\n\n${sender}`;

    return {
      subject,
      body,
      provider: 'fallback',
      model: 'template-fallback',
    };
  }

  async summarizeTimeline(
    input: SummarizeTimelineInput,
  ): Promise<SummarizeTimelineResult> {
    const entries = Array.isArray(input.entries) ? input.entries : [];
    const entityName = input.entityName || 'this record';

    if (entries.length === 0) {
      return {
        summary: `No timeline interactions recorded yet for ${entityName}.`,
        keyPoints: [],
        sentiment: 'neutral',
        nextAction: 'Send an introductory outreach email or schedule a discovery call.',
        provider: 'fallback',
      };
    }

    const combinedText = entries
      .map(
        (e) =>
          `[${e.date || 'n/a'}] (${e.type}) ${e.title || ''}: ${(e.content || '').slice(0, 300)}`,
      )
      .join('\n');

    const lower = combinedText.toLowerCase();
    const negativeSignals = ['cancel', 'refund', 'overdue', 'issue', 'delay', 'angry', 'churn'];
    const positiveSignals = ['approved', 'signed', 'paid', 'great', 'interested', 'confirmed', 'won'];
    const negCount = negativeSignals.filter((w) => lower.includes(w)).length;
    const posCount = positiveSignals.filter((w) => lower.includes(w)).length;
    const sentiment: SummarizeTimelineResult['sentiment'] =
      negCount > posCount ? 'at_risk' : posCount > negCount ? 'positive' : 'neutral';

    const llmOutput = await this.callChatCompletion(
      'Summarize the CRM timeline in 2-3 concise sentences focusing on current status and next action.',
      `Record: ${entityName}\nInteractions:\n${combinedText}`,
    );

    const keyPoints = entries.slice(0, 5).map((e) => {
      const label = e.title || e.type;
      const snippet = (e.content || '').trim().slice(0, 100);
      return snippet ? `${label}: ${snippet}` : label;
    });

    const nextAction =
      sentiment === 'at_risk'
        ? 'Escalate to the account owner and schedule a proactive follow-up call.'
        : sentiment === 'positive'
          ? 'Share proposal or confirm closing steps while momentum is high.'
          : 'Follow up with a concise recap and proposed next meeting date.';

    return {
      summary:
        llmOutput ||
        `${entries.length} interaction(s) recorded for ${entityName}. Overall signal appears ${sentiment.replace('_', ' ')}.`,
      keyPoints,
      sentiment,
      nextAction,
      provider: llmOutput ? 'llm' : 'fallback',
    };
  }

  scoreDeal(input: ScoreDealInput): ScoreDealResult {
    const factors: ScoreDealFactor[] = [];
    const recommendations: string[] = [];

    let score = typeof input.stageProbability === 'number'
      ? Math.min(100, Math.max(0, input.stageProbability))
      : 35;
    factors.push({
      factor: 'Stage baseline',
      impact: Math.round(score),
      reason: 'Starting probability from current pipeline stage.',
    });

    const daysSinceActivity = input.daysSinceLastActivity ?? 0;
    if (daysSinceActivity > 14) {
      score -= 18;
      factors.push({
        factor: 'Stale activity',
        impact: -18,
        reason: `No activity in ${daysSinceActivity} days.`,
      });
      recommendations.push('Re-engage the champion with a short check-in email or call.');
    } else if (daysSinceActivity <= 3 && (input.activityCount ?? 0) > 0) {
      score += 8;
      factors.push({
        factor: 'Recent engagement',
        impact: 8,
        reason: `Active touchpoint within the last ${daysSinceActivity} day(s).`,
      });
    }

    const daysInStage = input.daysInStage ?? 0;
    if (daysInStage > 30) {
      score -= 12;
      factors.push({
        factor: 'Stage aging',
        impact: -12,
        reason: `Deal has remained in the same stage for ${daysInStage} days.`,
      });
      recommendations.push('Clarify decision criteria and timeline to unblock stage progression.');
    }

    const opens = input.emailOpens ?? 0;
    const clicks = input.emailClicks ?? 0;
    if (opens > 0 || clicks > 0) {
      const boost = Math.min(15, opens * 2 + clicks * 5);
      score += boost;
      factors.push({
        factor: 'Email engagement',
        impact: boost,
        reason: `${opens} open(s) and ${clicks} click(s) tracked.`,
      });
    }

    if (input.hasReply) {
      score += 12;
      factors.push({
        factor: 'Prospect reply',
        impact: 12,
        reason: 'Two-way conversation is active.',
      });
    } else if (opens === 0 && clicks === 0) {
      recommendations.push('Test a new email subject line or try an alternate channel.');
    }

    if (input.hasOverdueInvoice) {
      score -= 20;
      factors.push({
        factor: 'Overdue invoice',
        impact: -20,
        reason: 'Account currently has an overdue invoice.',
      });
      recommendations.push('Coordinate with billing to resolve the overdue balance before closing.');
    }

    const winProbability = Math.round(Math.min(99, Math.max(1, score)));
    const riskLevel: ScoreDealResult['riskLevel'] =
      winProbability >= 65 ? 'low' : winProbability >= 40 ? 'medium' : 'high';

    if (recommendations.length === 0) {
      recommendations.push('Confirm next milestone date and stakeholders to keep momentum.');
    }

    return {
      winProbability,
      riskLevel,
      factors,
      recommendations,
      provider: 'heuristic',
    };
  }
}
