export type ReportEntity = 'contacts' | 'opportunities' | 'invoices' | 'activities';

export type ReportSchedule = 'daily' | 'weekly' | 'monthly';

export interface ReportFilter {
  field: string;
  operator: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'ilike' | 'in';
  value: any;
}

export interface CreateReportInput {
  name: string;
  description?: string;
  entity: ReportEntity;
  filters?: ReportFilter[];
  fields?: string[];
  groupBy?: string;
  dateRangeDays?: number;
  currency?: string;
  schedule?: ReportSchedule | null;
  recipients?: string[];
}

export interface UpdateReportInput extends Partial<CreateReportInput> {}

export const REPORT_ENTITY_CONFIG: Record<
  ReportEntity,
  { model: string; dateField: string; defaultFields: string[]; baseDomain: any[] }
> = {
  contacts: {
    model: 'res.partner',
    dateField: 'create_date',
    defaultFields: ['id', 'name', 'email', 'phone', 'is_company', 'create_date'],
    baseDomain: [['active', '=', true]],
  },
  opportunities: {
    model: 'crm.lead',
    dateField: 'create_date',
    defaultFields: ['id', 'name', 'stage_id', 'user_id', 'expected_revenue', 'probability', 'create_date'],
    baseDomain: [['type', '=', 'opportunity']],
  },
  invoices: {
    model: 'account.move',
    dateField: 'invoice_date',
    defaultFields: ['id', 'name', 'partner_id', 'move_type', 'state', 'payment_state', 'amount_total', 'amount_residual', 'currency_id', 'invoice_date'],
    baseDomain: [['move_type', 'in', ['out_invoice', 'out_refund']], ['state', '!=', 'cancel']],
  },
  activities: {
    model: 'mail.activity',
    dateField: 'date_deadline',
    defaultFields: ['id', 'summary', 'res_model', 'res_id', 'user_id', 'date_deadline', 'state'],
    baseDomain: [],
  },
};
