export type ServerFieldErrors = Record<string, string>;

function asMessage(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(asMessage).filter(Boolean).join('；');
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return asMessage(record.message ?? record.error ?? record.reason);
  }
  return '';
}

export function normalizeServerFieldErrors(details: unknown): ServerFieldErrors {
  if (!details) return {};
  if (typeof details === 'object' && !Array.isArray(details)) {
    const record = details as Record<string, unknown>;
    const source = record.fieldErrors ?? record.fields ?? record.errors ?? record;
    if (source && typeof source === 'object' && !Array.isArray(source)) {
      return Object.fromEntries(
        Object.entries(source as Record<string, unknown>)
          .map(([field, value]) => [field, asMessage(value)] as const)
          .filter(([, message]) => Boolean(message)),
      );
    }
  }
  if (Array.isArray(details)) {
    return Object.fromEntries(
      details.map((item) => {
        if (item && typeof item === 'object') {
          const record = item as Record<string, unknown>;
          const field = asMessage(record.field ?? record.path ?? record.name);
          return [field, asMessage(record.message ?? record.error)] as const;
        }
        return ['', asMessage(item)] as const;
      }).filter(([field, message]) => field && message),
    );
  }
  return {};
}
