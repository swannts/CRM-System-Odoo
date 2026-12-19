import type { WorkflowCondition } from './workflows.types.js';

export function getValueByPath(obj: Record<string, any>, path: string): unknown {
  if (!path) return undefined;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined || typeof acc !== 'object') {
      return undefined;
    }
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

export function evaluateCondition(
  payload: Record<string, any>,
  condition: WorkflowCondition,
): boolean {
  const actual = getValueByPath(payload, condition.field);
  const expected = condition.value;

  switch (condition.operator) {
    case 'exists':
      return actual !== undefined && actual !== null && actual !== '';
    case 'eq':
      return actual === expected;
    case 'neq':
      return actual !== expected;
    case 'contains':
      return (
        typeof actual === 'string' &&
        typeof expected === 'string' &&
        actual.toLowerCase().includes(expected.toLowerCase())
      );
    case 'gt':
      return Number(actual) > Number(expected);
    case 'gte':
      return Number(actual) >= Number(expected);
    case 'lt':
      return Number(actual) < Number(expected);
    case 'lte':
      return Number(actual) <= Number(expected);
    case 'in':
      return Array.isArray(expected) ? expected.includes(actual) : false;
    default:
      return false;
  }
}

export function evaluateConditions(
  payload: Record<string, any>,
  conditions: WorkflowCondition[],
): boolean {
  if (!Array.isArray(conditions) || conditions.length === 0) return true;
  return conditions.every((cond) => evaluateCondition(payload, cond));
}

export function interpolateTemplate(
  template: string,
  payload: Record<string, any>,
): string {
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, rawPath: string) => {
    const value = getValueByPath(payload, rawPath);
    if (value === undefined || value === null) return '';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  });
}
