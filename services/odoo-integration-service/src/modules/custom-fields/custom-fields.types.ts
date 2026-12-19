export const CUSTOM_FIELD_ENTITIES = ['contact', 'company', 'deal', 'ticket'] as const;
export type CustomFieldEntity = (typeof CUSTOM_FIELD_ENTITIES)[number];

export const CUSTOM_FIELD_TYPES = [
  'text',
  'number',
  'date',
  'boolean',
  'select',
  'multi_select',
] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

export interface CreateCustomFieldInput {
  entity: CustomFieldEntity;
  fieldKey: string;
  label: string;
  fieldType: CustomFieldType;
  options?: string[];
  isRequired?: boolean;
  defaultValue?: string;
  sortOrder?: number;
}

export interface UpdateCustomFieldInput {
  label?: string;
  options?: string[];
  isRequired?: boolean;
  defaultValue?: string | null;
  sortOrder?: number;
}

export interface DuplicateCandidate {
  id: string | number;
  name?: string;
  email?: string;
  phone?: string;
  domain?: string;
}

export function normalizeFieldKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}
