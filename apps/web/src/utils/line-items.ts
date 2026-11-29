export interface LineItem {
  item: string;
  account: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  description: string;
}

export function safeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  return JSON.stringify(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function emptyLineItem(): LineItem {
  return { item: '', account: '', quantity: 1, unitPrice: 0, amount: 0, description: '' };
}

export function parseLineItems(value: unknown): LineItem[] {
  if (!value) return [];
  try {
    const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((rawItem): LineItem => {
      const item = isRecord(rawItem) ? rawItem : {};
      return {
        item: safeText(item.item ?? item.name ?? item.code),
        account: safeText(item.account ?? item.supplier),
        quantity: Number(item.quantity ?? 1),
        unitPrice: Number(item.unitPrice ?? item.unit_price ?? 0),
        amount: Number(item.amount ?? 0),
        description: safeText(item.description ?? item.remark),
      };
    });
  } catch {
    return [];
  }
}
