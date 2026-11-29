import dayjs from 'dayjs';
import type { PageFormSchema } from '../components/form-schema';

type Translate = (path: string, params?: Record<string, string | number>) => string;

function numberValue(value: unknown): number | null {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function dateValue(value: unknown): dayjs.Dayjs | null {
  if (dayjs.isDayjs(value)) return value;
  if (typeof value === 'string' && value) {
    const parsed = dayjs(value);
    return parsed.isValid() ? parsed : null;
  }
  return null;
}

export function validateCrossFields(
  schema: PageFormSchema,
  values: Record<string, unknown>,
  t: Translate,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const names = new Set(schema.fields.map((field) => field.name));

  for (const startName of names) {
    if (!/(^|_)(start|from)(_|$)/.test(startName)) continue;
    const endName = startName
      .replace(/(^|_)(start|from)(_|$)/, '$1end$3')
      .replace(/_$/, '');
    if (!names.has(endName)) continue;
    const start = dateValue(values[startName]);
    const end = dateValue(values[endName]);
    if (start && end && end.isBefore(start)) errors[endName] = t('form.dateRangeInvalid');
  }

  for (const minName of names) {
    if (!minName.endsWith('_min') && minName !== 'min') continue;
    const maxName = minName.replace(/_min$/, '_max');
    if (!names.has(maxName)) continue;
    const min = numberValue(values[minName]);
    const max = numberValue(values[maxName]);
    if (min !== null && max !== null && max < min) errors[maxName] = t('form.numberRangeInvalid');
  }

  if (names.has('quantity') && names.has('unit_price') && names.has('amount')) {
    const quantity = numberValue(values.quantity);
    const unitPrice = numberValue(values.unit_price);
    const amount = numberValue(values.amount);
    if (quantity !== null && unitPrice !== null && amount !== null && Math.abs(quantity * unitPrice - amount) > 0.01) {
      errors.amount = t('form.amountMatchInvalid');
    }
  }

  return errors;
}
