/**
 * Cross-month bill-day cycle + urgency scoring for QuotaVault.
 * Bill day 31 in short months clamps to the last day of that month.
 * Subscription expire / periods derive from startYearMonth + plan billingPeriod.
 */

export type BillCycleInput = {
  billDay: number;
  /** HH:mm in account timezone */
  billTime: string;
  /** IANA timezone, e.g. Asia/Shanghai */
  timezone?: string | null;
  /** YYYY-MM subscription start */
  startYearMonth?: string | null;
  /** month | year | once — from subscription type */
  billingPeriod?: string | null;
  /** When false, hard stop at end of the single purchased term */
  autoRenew?: boolean | null;
  quotaTotal: number;
  quotaUsed: number;
};

export type BillCycleSnapshot = {
  periodStart: string; // ISO
  periodEnd: string; // ISO (= next reset)
  nextResetAt: string;
  hoursUntilReset: number;
  daysUntilReset: number;
  remaining: number;
  remainingPct: number;
  usedPct: number;
  /** remaining ÷ hoursUntilReset — higher = use first */
  urgencyScore: number;
  /** < 5 days left AND remaining > 30% */
  preferUse: boolean;
  /** End of current (or sole) subscription term ISO, or null */
  expiresAt: string | null;
};

export type SubscriptionProgress = {
  startYearMonth: string | null;
  /** 1-based period index within the current term */
  currentPeriod: number | null;
  /** From subscription type: 12 annual, 1 month/once */
  totalPeriods: number | null;
  /** YYYY-MM of term end */
  expiresYearMonth: string | null;
  /** YYYY-MM-DD of term end at bill day */
  expiresDate: string | null;
  /** ISO expire instant */
  expiresAt: string | null;
  /** months per period: 1 / 12 / null(once) */
  periodMonths: number | null;
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInMonth(y: number, m1: number): number {
  return new Date(Date.UTC(y, m1, 0)).getUTCDate();
}

function clampDay(day: number, y: number, m1: number): number {
  const d = Math.min(31, Math.max(1, Math.round(day) || 1));
  return Math.min(d, daysInMonth(y, m1));
}

function parseBillTime(billTime: string): { h: number; m: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec((billTime || '00:00').trim());
  if (!m) return { h: 0, m: 0 };
  return {
    h: Math.min(23, Math.max(0, Number(m[1]))),
    m: Math.min(59, Math.max(0, Number(m[2]))),
  };
}

function normalizeTz(tz?: string | null): string {
  const v = (tz || 'UTC').trim() || 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: v });
    return v;
  } catch {
    return 'UTC';
  }
}

type TzParts = { y: number; m: number; d: number; h: number; min: number };

function getTzParts(date: Date, timeZone: string): TzParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return {
    y: Number(map.year),
    m: Number(map.month),
    d: Number(map.day),
    h: Number(map.hour),
    min: Number(map.minute),
  };
}

/**
 * UTC instant for a civil date+time in an IANA timezone.
 * date = YYYY-MM-DD, time = HH:mm
 */
export function instantInTimeZone(
  ymd: string,
  hm: string,
  timeZone: string,
): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const { h, m: min } = parseBillTime(hm);
  const tz = normalizeTz(timeZone);

  let utc = Date.UTC(y, mo - 1, d, h, min, 0);
  for (let i = 0; i < 4; i++) {
    const parts = getTzParts(new Date(utc), tz);
    const asUtc = Date.UTC(parts.y, parts.m - 1, parts.d, parts.h, parts.min, 0);
    const desired = Date.UTC(y, mo - 1, d, h, min, 0);
    const delta = desired - asUtc;
    if (delta === 0) break;
    utc += delta;
  }
  return new Date(utc);
}

/**
 * Term length in months from subscription billingPeriod.
 * Annual → 12 periods; monthly / once → 1.
 */
export function totalPeriodsFromBilling(billingPeriod?: string | null): number {
  const v = (billingPeriod || 'month').trim().toLowerCase();
  if (v === 'year' || v === 'annual' || v === 'yr') return 12;
  return 1;
}

/** @deprecated use totalPeriodsFromBilling — periods are always monthly steps */
export function periodUnitMonths(billingPeriod?: string | null): number | null {
  const v = (billingPeriod || 'month').trim().toLowerCase();
  if (v === 'once' || v === 'lifetime' || v === 'one-time') return null;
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

/**
 * Derive startYearMonth so period `currentPeriod` (1-based, monthly) contains `nowYm`.
 * expires = start + totalPeriods(billingPeriod).
 */
export function startYearMonthFromPeriod(
  currentPeriod: number,
  _billingPeriod: string | null | undefined,
  nowYm: string,
): string | null {
  const period = Math.max(1, Math.round(currentPeriod) || 1);
  return addMonthsYm(nowYm, -(period - 1));
}

/**
 * Progress + expire from startYearMonth + subscription billingPeriod.
 * - totalPeriods: 12 (annual) or 1 (month/once) from plan
 * - currentPeriod: month index within the current term (1..totalPeriods)
 * - expires: end of current term = termStart + totalPeriods months at billDay/time
 * - autoRenew: after a term ends, roll into the next term for currentPeriod/expire
 */
export function computeSubscriptionProgress(input: {
  startYearMonth?: string | null;
  billingPeriod?: string | null;
  autoRenew?: boolean | null;
  billDay: number;
  billTime: string;
  timezone?: string | null;
  now?: Date;
}): SubscriptionProgress {
  const totalPeriods = totalPeriodsFromBilling(input.billingPeriod);
  const empty: SubscriptionProgress = {
    startYearMonth: null,
    currentPeriod: null,
    totalPeriods,
    expiresYearMonth: null,
    expiresDate: null,
    expiresAt: null,
    periodMonths: totalPeriods,
  };
  const start = normalizeYearMonth(input.startYearMonth);
  if (!start) return empty;

  const tz = normalizeTz(input.timezone);
  const now = input.now ?? new Date();
  const { y: ny, m: nm } = tzYmd(now, tz);
  const nowYm = `${ny}-${pad2(nm)}`;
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
  const expiresYm = addMonthsYm(termStart, totalPeriods);
  const [ey, em] = expiresYm.split('-').map(Number);
  const expDay = clampDay(input.billDay, ey, em);
  const expiresDate = `${expiresYm}-${pad2(expDay)}`;
  const expiresAtDate = instantInTimeZone(expiresDate, input.billTime, tz);

  return {
    startYearMonth: start,
    currentPeriod,
    totalPeriods,
    expiresYearMonth: expiresYm,
    expiresDate,
    expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
    periodMonths: totalPeriods,
  };
}

/** Actual subscription expire instant from a YYYY-MM-DD + billTime in timezone. */
export function computeExpiresAt(
  expiresDate: string | null | undefined,
  billTime: string,
  timezone?: string | null,
): Date | null {
  if (!expiresDate?.trim()) return null;
  return instantInTimeZone(expiresDate.trim(), billTime, normalizeTz(timezone));
}

/** Wall-clock Y/M/D in a timezone. */
function tzYmd(now: Date, timeZone: string): { y: number; m: number; d: number } {
  const p = getTzParts(now, timeZone);
  return { y: p.y, m: p.m, d: p.d };
}

/** Instant for year/month(1-based)/billDay+time in timezone. */
export function billInstant(
  y: number,
  m1: number,
  billDay: number,
  billTime: string,
  timeZone: string = 'UTC',
): Date {
  let yy = y;
  let mm = m1;
  while (mm < 1) {
    mm += 12;
    yy -= 1;
  }
  while (mm > 12) {
    mm -= 12;
    yy += 1;
  }
  const d = clampDay(billDay, yy, mm);
  const ymd = `${yy}-${pad2(mm)}-${pad2(d)}`;
  return (
    instantInTimeZone(ymd, billTime, timeZone) ??
    new Date(yy, mm - 1, d, parseBillTime(billTime).h, parseBillTime(billTime).m, 0, 0)
  );
}

/**
 * Current billing window [periodStart, periodEnd).
 * periodEnd is the next reset instant.
 * `periodOffset` shifts by whole bill periods (negative = past).
 */
export function currentBillPeriod(
  billDay: number,
  billTime: string,
  now: Date = new Date(),
  timeZone: string = 'UTC',
  periodOffset = 0,
): { periodStart: Date; periodEnd: Date } {
  const tz = normalizeTz(timeZone);
  const { y, m } = tzYmd(now, tz);

  let start = billInstant(y, m, billDay, billTime, tz);
  if (now < start) {
    start = billInstant(y, m - 1, billDay, billTime, tz);
  }
  if (periodOffset !== 0) {
    const p = getTzParts(start, tz);
    start = billInstant(p.y, p.m + periodOffset, billDay, billTime, tz);
  }
  const startParts = getTzParts(start, tz);
  const end = billInstant(startParts.y, startParts.m + 1, billDay, billTime, tz);
  return { periodStart: start, periodEnd: end };
}

/** YYYY-MM of the bill-period start that contains `now`, shifted by `periodOffset`. */
export function billPeriodYearMonth(
  billDay: number,
  billTime: string,
  now: Date = new Date(),
  timeZone: string = 'UTC',
  periodOffset = 0,
): string {
  const tz = normalizeTz(timeZone);
  const { periodStart } = currentBillPeriod(billDay, billTime, now, tz, periodOffset);
  const p = getTzParts(periodStart, tz);
  return `${p.y}-${pad2(p.m)}`;
}

/**
 * UI month picker value → relative period offset from calendar "now".
 * Selecting previous calendar month means one bill period backward
 * (the YYYY-MM label itself is only an offset calculator).
 */
export function uiMonthToPeriodOffset(
  selectedYm: string | null | undefined,
  now: Date = new Date(),
  timeZone: string = 'UTC',
): number {
  const sel = normalizeYearMonth(selectedYm);
  if (!sel) return 0;
  const tz = normalizeTz(timeZone);
  const { y, m } = tzYmd(now, tz);
  const currentYm = `${y}-${pad2(m)}`;
  return monthsBetweenYm(currentYm, sel);
}

export function computeCycle(
  input: BillCycleInput,
  now: Date = new Date(),
): BillCycleSnapshot {
  const tz = normalizeTz(input.timezone);
  const { periodStart, periodEnd } = currentBillPeriod(
    input.billDay,
    input.billTime,
    now,
    tz,
  );

  const progress = computeSubscriptionProgress({
    startYearMonth: input.startYearMonth,
    billingPeriod: input.billingPeriod,
    autoRenew: input.autoRenew,
    billDay: input.billDay,
    billTime: input.billTime,
    timezone: tz,
    now,
  });
  const expiresAtDate = progress.expiresAt ? new Date(progress.expiresAt) : null;
  const autoRenew = input.autoRenew !== false;

  // Without auto-renew, the hard stop is the term expire instant.
  let targetEnd = periodEnd;
  if (!autoRenew && expiresAtDate) {
    targetEnd = expiresAtDate;
  }

  const ms = Math.max(0, targetEnd.getTime() - now.getTime());
  const hoursUntilReset = ms / 3_600_000;
  const daysUntilReset = ms / 86_400_000;
  const remaining = Math.max(0, input.quotaTotal - input.quotaUsed);
  const remainingPct =
    input.quotaTotal > 0 ? (remaining / input.quotaTotal) * 100 : 0;
  const usedPct =
    input.quotaTotal > 0 ? Math.min(100, (input.quotaUsed / input.quotaTotal) * 100) : 0;
  const urgencyScore =
    hoursUntilReset > 0 ? remaining / hoursUntilReset : remaining > 0 ? Infinity : 0;
  const preferUse = daysUntilReset < 5 && remainingPct > 30;

  return {
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    nextResetAt: targetEnd.toISOString(),
    hoursUntilReset: Math.round(hoursUntilReset * 100) / 100,
    daysUntilReset: Math.round(daysUntilReset * 100) / 100,
    remaining: Math.round(remaining * 1000) / 1000,
    remainingPct: Math.round(remainingPct * 10) / 10,
    usedPct: Math.round(usedPct * 10) / 10,
    urgencyScore: Number.isFinite(urgencyScore)
      ? Math.round(urgencyScore * 1000) / 1000
      : urgencyScore,
    preferUse,
    expiresAt: progress.expiresAt,
  };
}

/** Sort comparator: preferUse first, then higher urgencyScore. */
export function compareByUrgency(
  a: { cycle: BillCycleSnapshot },
  b: { cycle: BillCycleSnapshot },
): number {
  if (a.cycle.preferUse !== b.cycle.preferUse) {
    return a.cycle.preferUse ? -1 : 1;
  }
  const sa = a.cycle.urgencyScore;
  const sb = b.cycle.urgencyScore;
  if (sa === sb) return 0;
  if (!Number.isFinite(sa)) return -1;
  if (!Number.isFinite(sb)) return 1;
  return sb - sa;
}

export function formatCountdown(hoursUntilReset: number): string {
  if (hoursUntilReset <= 0) return 'resetting soon';
  const totalMin = Math.round(hoursUntilReset * 60);
  const d = Math.floor(totalMin / (60 * 24));
  const h = Math.floor((totalMin % (60 * 24)) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function normalizeTimezone(raw?: string | null): string {
  return normalizeTz(raw);
}

export { pad2, daysInMonth, clampDay };
