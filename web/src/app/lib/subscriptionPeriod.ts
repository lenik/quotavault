/** Client-side helpers mirroring backend billCycle subscription progress. */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Annual → 12; month / once → 1. */
export function totalPeriodsFromBilling(billingPeriod?: string | null): number {
  const v = (billingPeriod || 'month').trim().toLowerCase();
  if (v === 'year' || v === 'annual' || v === 'yr') return 12;
  return 1;
}

export function normalizeYearMonth(raw?: string | null): string | null {
  if (raw == null || !String(raw).trim()) return null;
  const m = /^(\d{4})-(\d{1,2})/.exec(String(raw).trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Math.min(12, Math.max(1, Number(m[2])));
  if (!Number.isFinite(y) || y < 1970 || y > 2100) return null;
  return `${y}-${pad2(mo)}`;
}

export function addMonthsYm(ym: string, delta: number): string {
  const [ys, ms] = ym.split('-').map(Number);
  const idx = ys * 12 + (ms - 1) + delta;
  const y = Math.floor(idx / 12);
  const m = ((idx % 12) + 12) % 12 + 1;
  return `${y}-${pad2(m)}`;
}

export function monthsBetweenYm(start: string, end: string): number {
  const [y1, m1] = start.split('-').map(Number);
  const [y2, m2] = end.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function nowYearMonth(timeZone = 'UTC'): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
    });
    const map: Record<string, string> = {};
    for (const p of fmt.formatToParts(new Date())) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    return `${map.year}-${map.month}`;
  } catch {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }
}

/** Start so that monthly `currentPeriod` contains now; expires = start + term months. */
export function startFromCurrentPeriod(
  currentPeriod: number,
  _billingPeriod: string | null | undefined,
  nowYm: string,
): string | null {
  const period = Math.max(1, Math.round(currentPeriod) || 1);
  return addMonthsYm(nowYm, -(period - 1));
}

export function currentPeriodFromStart(
  startYearMonth: string | null | undefined,
  billingPeriod: string | null | undefined,
  nowYm: string,
  autoRenew = true,
): number | null {
  const start = normalizeYearMonth(startYearMonth);
  if (!start) return null;
  const total = totalPeriodsFromBilling(billingPeriod);
  const months = monthsBetweenYm(start, nowYm);
  if (autoRenew && total > 0) {
    const termIndex = Math.floor(Math.max(0, months) / total);
    const termStart = addMonthsYm(start, termIndex * total);
    return monthsBetweenYm(termStart, nowYm) + 1;
  }
  return Math.max(1, Math.min(total, months + 1));
}

export function previewSubscription(input: {
  startYearMonth?: string | null;
  billingPeriod?: string | null;
  autoRenew?: boolean;
  timezone?: string;
}): {
  startYearMonth: string | null;
  currentPeriod: number | null;
  totalPeriods: number;
  expiresYearMonth: string | null;
} {
  const totalPeriods = totalPeriodsFromBilling(input.billingPeriod);
  const start = normalizeYearMonth(input.startYearMonth);
  if (!start) {
    return {
      startYearMonth: null,
      currentPeriod: null,
      totalPeriods,
      expiresYearMonth: null,
    };
  }
  const nowYm = nowYearMonth(input.timezone || 'UTC');
  const autoRenew = input.autoRenew !== false;
  const months = monthsBetweenYm(start, nowYm);
  let termStart = start;
  let currentPeriod: number;
  if (autoRenew && totalPeriods > 0) {
    const termIndex = Math.floor(Math.max(0, months) / totalPeriods);
    termStart = addMonthsYm(start, termIndex * totalPeriods);
    currentPeriod = monthsBetweenYm(termStart, nowYm) + 1;
  } else {
    currentPeriod = Math.max(1, Math.min(totalPeriods, months + 1));
  }
  return {
    startYearMonth: start,
    currentPeriod,
    totalPeriods,
    expiresYearMonth: addMonthsYm(termStart, totalPeriods),
  };
}
