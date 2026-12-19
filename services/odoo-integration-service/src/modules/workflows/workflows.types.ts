export type ConditionOperator =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'exists'
  | 'in';

export interface WorkflowCondition {
  field: string;
  operator: ConditionOperator;
  value?: unknown;
}

export type WorkflowActionType =
  | 'webhook'
  | 'send_email'
  | 'emit_event'
  | 'send_notification';

export interface WorkflowAction {
  type: WorkflowActionType;
  config: Record<string, any>;
}

export interface CreateWorkflowInput {
  name: string;
  description?: string;
  isActive?: boolean;
  triggerEvent: string;
  conditions?: WorkflowCondition[];
  actions?: WorkflowAction[];
}

export interface UpdateWorkflowInput {
  name?: string;
  description?: string;
  isActive?: boolean;
  triggerEvent?: string;
  conditions?: WorkflowCondition[];
  actions?: WorkflowAction[];
}

export interface WorkflowActionResult {
  type: WorkflowActionType;
  ok: boolean;
  detail?: unknown;
  error?: string;
}

export const SUPPORTED_WORKFLOW_TOPICS = [
  'billing.payment.recorded',
  'booking.appointment.reminder',
  'booking.appointment.updated',
  'crm.activity.reminder',
  'crm.lead.created',
  'crm.deal.stage_changed',
  'email.opened',
  'email.clicked',
  'email.bounced',
] as const;
