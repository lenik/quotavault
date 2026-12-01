/** Client mirror of backend quota helpers. */

export const QUOTA_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export type QuotaSlot = (typeof QUOTA_SLOTS)[number];
export type QuotaKey = `quota${QuotaSlot}`;

export type QuotaDef = {
  name: string;
  unit: string;
};

export type QuotaDefs = Array<QuotaDef | null>;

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

export function activeQuotaSlots(defs: QuotaDefs): QuotaSlot[] {
  return QUOTA_SLOTS.filter((n) => defs[n - 1] != null);
}

/**
 * Usage UI: show a sub-quota only when account capacity is defined,
 * or when usage already has a filled value (e.g. check-in).
 */
export function visibleUsageQuotaSlots(input: {
  capacity?: Partial<Record<QuotaKey, number | null>> | null;
  quotas?: Partial<Record<QuotaKey, number | null>> | null;
}): QuotaSlot[] {
  return QUOTA_SLOTS.filter((n) => {
    const k = quotaKey(n);
    const cap = input.capacity?.[k];
    if (cap != null && Number.isFinite(Number(cap))) return true;
    const used = input.quotas?.[k];
    return used != null && Number(used) > 0;
  });
}

export const TIMEZONES = [
  'UTC',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Moscow',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
];

export function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
