export type EmailDraftTone = 'professional' | 'friendly' | 'concise' | 'persuasive';

export interface EmailDraftInput {
  recipientName?: string;
  recipientEmail?: string;
  companyName?: string;
  context: string;
  subjectHint?: string;
  tone?: EmailDraftTone;
  senderName?: string;
}

export interface EmailDraftResult {
  subject: string;
  body: string;
  provider: 'llm' | 'fallback';
  model: string;
}

export interface TimelineEntry {
  type: 'email' | 'note' | 'call' | 'meeting' | 'task' | string;
  title?: string;
  content?: string;
  author?: string;
  date?: string;
}

export interface SummarizeTimelineInput {
  entityName?: string;
  entries: TimelineEntry[];
}

export interface SummarizeTimelineResult {
  summary: string;
  keyPoints: string[];
  sentiment: 'positive' | 'neutral' | 'at_risk';
  nextAction: string;
  provider: 'llm' | 'fallback';
}

export interface ScoreDealInput {
  dealName?: string;
  stageProbability?: number; // 0..100
  expectedRevenue?: number;
  daysSinceLastActivity?: number;
  daysInStage?: number;
  emailOpens?: number;
  emailClicks?: number;
  hasReply?: boolean;
  activityCount?: number;
  hasOverdueInvoice?: boolean;
}

export interface ScoreDealFactor {
  factor: string;
  impact: number; // positive or negative delta
  reason: string;
}

export interface ScoreDealResult {
  winProbability: number; // 0..100
  riskLevel: 'low' | 'medium' | 'high';
  factors: ScoreDealFactor[];
  recommendations: string[];
  provider: 'heuristic';
}
