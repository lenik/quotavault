/** Shared quota1..quota10 helpers for accounts, usage, and provider defs. */

export const QUOTA_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type QuotaSlot = (typeof QUOTA_SLOTS)[number];
export type QuotaKey = `quota${QuotaSlot}`;

export type QuotaDef = {
  name: string;
  unit: string;
};

export type QuotaDefs = Array<QuotaDef | null>;

export const CURSOR_QUOTA_DEFS: QuotaDefs = [
  { name: 'Cursor Models', unit: '~M tokens' },
  { name: 'Other Models', unit: '~M tokens' },
  { name: 'On-Demand usage', unit: '~M tokens' },
  null,
  null,
  null,
  null,
  null,
  null,
  null,
];

export function quotaKey(n: QuotaSlot): QuotaKey {
  return `quota${n}`;
}

export function emptyQuotaValues(): Record<QuotaKey, number | null> {
  const out = {} as Record<QuotaKey, number | null>;
  for (const n of QUOTA_SLOTS) out[quotaKey(n)] = null;
  return out;
}

export function zeroQuotaValues(): Record<QuotaKey, number> {
  const out = {} as Record<QuotaKey, number>;
  for (const n of QUOTA_SLOTS) out[quotaKey(n)] = 0;
  return out;
}

export function readQuotaValues(
  row: Partial<Record<QuotaKey, number | null | undefined>>,
): Record<QuotaKey, number | null> {
  const out = emptyQuotaValues();
  for (const n of QUOTA_SLOTS) {
    const k = quotaKey(n);
    const v = row[k];
    out[k] = v == null || Number.isNaN(Number(v)) ? null : Number(v);
  }
  return out;
}

export function readQuotaUsed(
  row: Partial<Record<QuotaKey, number | null | undefined>>,
): Record<QuotaKey, number> {
  const out = zeroQuotaValues();
  for (const n of QUOTA_SLOTS) {
    const k = quotaKey(n);
    const v = row[k];
    out[k] = v == null || Number.isNaN(Number(v)) ? 0 : Math.max(0, Number(v));
  }
  return out;
}

/** Parse capacity/consumed map from API body; only defined slots. */
export function parseQuotaInput(
  raw: unknown,
): Partial<Record<QuotaKey, number | null>> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<Record<QuotaKey, number | null>> = {};
  for (const n of QUOTA_SLOTS) {
    const k = quotaKey(n);
    if (!(k in obj)) continue;
    const v = obj[k];
    if (v == null || v === '') {
      out[k] = null;
      continue;
    }
    const num = Number(v);
    out[k] = Number.isFinite(num) ? Math.max(0, num) : null;
  }
  return out;
}

export function normalizeQuotaDefs(raw: unknown): QuotaDefs {
  const defs: QuotaDefs = Array.from({ length: 10 }, () => null);
  if (!raw) return defs;
  let arr: unknown[] = [];
  if (typeof raw === 'string') {
    try {
      arr = JSON.parse(raw);
    } catch {
      return defs;
    }
  } else if (Array.isArray(raw)) {
    arr = raw;
  } else {
    return defs;
  }
  for (let i = 0; i < 10; i++) {
    const item = arr[i];
    if (!item || typeof item !== 'object') {
      defs[i] = null;
      continue;
    }
    const name = String((item as { name?: unknown }).name || '').trim();
    const unit = String((item as { unit?: unknown }).unit || '').trim();
    defs[i] = name ? { name, unit } : null;
  }
  return defs;
}

export function serializeQuotaDefs(defs: QuotaDefs | null | undefined): string | null {
  if (!defs) return null;
  const normalized = normalizeQuotaDefs(defs);
  if (normalized.every((d) => d == null)) return null;
  return JSON.stringify(normalized);
}

export function parseQuotaDefsJson(raw?: string | null): QuotaDefs {
  return normalizeQuotaDefs(raw);
}

/** Active (named) slots from provider defs. */
export function activeQuotaSlots(defs: QuotaDefs): QuotaSlot[] {
  return QUOTA_SLOTS.filter((n) => defs[n - 1] != null);
}
