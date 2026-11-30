/** Pure stats helpers over monthly usage rows. */

export type UsageStatRow = {
  accountId: string;
  alias: string;
  category: string;
  provider: string;
  yearMonth: string;
  used: number;
  quotaTotal: number;
};

export type MonthSummary = {
  yearMonth: string;
  accountCount: number;
  totalUsed: number;
  totalQuota: number;
  remaining: number;
  usedPct: number;
  avgUsed: number;
};

export type BreakdownItem = {
  key: string;
  used: number;
  quotaTotal: number;
  remaining: number;
  usedPct: number;
  sharePct: number;
  accountCount: number;
};

export type UsageStats = {
  months: MonthSummary[];
  byCategory: BreakdownItem[];
  byProvider: BreakdownItem[];
  byAccount: BreakdownItem[];
  topBurn: { alias: string; used: number; usedPct: number }[];
  mom: {
    current: string | null;
    previous: string | null;
    usedDelta: number;
    usedDeltaPct: number | null;
  };
  totals: {
    totalUsed: number;
    totalQuota: number;
    remaining: number;
    usedPct: number;
  };
};

function pct(n: number, d: number): number {
  if (d <= 0) return 0;
  return Math.round((n / d) * 1000) / 10;
}

function summarizeMonth(yearMonth: string, rows: UsageStatRow[]): MonthSummary {
  const totalUsed = rows.reduce((s, r) => s + r.used, 0);
  const totalQuota = rows.reduce((s, r) => s + r.quotaTotal, 0);
  return {
    yearMonth,
    accountCount: rows.length,
    totalUsed: round3(totalUsed),
    totalQuota: round3(totalQuota),
    remaining: round3(Math.max(0, totalQuota - totalUsed)),
    usedPct: pct(totalUsed, totalQuota),
    avgUsed: rows.length ? round3(totalUsed / rows.length) : 0,
  };
}

function breakdown(
  rows: UsageStatRow[],
  keyOf: (r: UsageStatRow) => string,
): BreakdownItem[] {
  const map = new Map<string, { used: number; quota: number; accounts: Set<string> }>();
  for (const r of rows) {
    const key = keyOf(r) || '—';
    const cur = map.get(key) ?? { used: 0, quota: 0, accounts: new Set() };
    cur.used += r.used;
    cur.quota += r.quotaTotal;
    cur.accounts.add(r.accountId);
    map.set(key, cur);
  }
  const totalUsed = [...map.values()].reduce((s, v) => s + v.used, 0) || 1;
  return [...map.entries()]
    .map(([key, v]) => ({
      key,
      used: round3(v.used),
      quotaTotal: round3(v.quota),
      remaining: round3(Math.max(0, v.quota - v.used)),
      usedPct: pct(v.used, v.quota),
      sharePct: pct(v.used, totalUsed),
      accountCount: v.accounts.size,
    }))
    .sort((a, b) => b.used - a.used);
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function computeUsageStats(
  rows: UsageStatRow[],
  focusMonth?: string | null,
): UsageStats {
  const byMonth = new Map<string, UsageStatRow[]>();
  for (const r of rows) {
    const list = byMonth.get(r.yearMonth) ?? [];
    list.push(r);
    byMonth.set(r.yearMonth, list);
  }
  const months = [...byMonth.keys()]
    .sort()
    .reverse()
    .map((ym) => summarizeMonth(ym, byMonth.get(ym)!));

  const focus =
    focusMonth && byMonth.has(focusMonth)
      ? focusMonth
      : months[0]?.yearMonth ?? null;
  const focusRows = focus ? byMonth.get(focus)! : [];

  const prevIdx = months.findIndex((m) => m.yearMonth === focus);
  const prev = prevIdx >= 0 ? months[prevIdx + 1] : undefined;
  const cur = months.find((m) => m.yearMonth === focus);
  const usedDelta = (cur?.totalUsed ?? 0) - (prev?.totalUsed ?? 0);
  const usedDeltaPct =
    prev && prev.totalUsed > 0 ? pct(usedDelta, prev.totalUsed) : null;

  const totalUsed = focusRows.reduce((s, r) => s + r.used, 0);
  const totalQuota = focusRows.reduce((s, r) => s + r.quotaTotal, 0);

  return {
    months,
    byCategory: breakdown(focusRows, (r) => r.category),
    byProvider: breakdown(focusRows, (r) => r.provider),
    byAccount: breakdown(focusRows, (r) => r.alias),
    topBurn: focusRows
      .map((r) => ({
        alias: r.alias,
        used: round3(r.used),
        usedPct: pct(r.used, r.quotaTotal),
      }))
      .sort((a, b) => b.usedPct - a.usedPct)
      .slice(0, 8),
    mom: {
      current: focus,
      previous: prev?.yearMonth ?? null,
      usedDelta: round3(usedDelta),
      usedDeltaPct,
    },
    totals: {
      totalUsed: round3(totalUsed),
      totalQuota: round3(totalQuota),
      remaining: round3(Math.max(0, totalQuota - totalUsed)),
      usedPct: pct(totalUsed, totalQuota),
    },
  };
}

export function currentYearMonth(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** Map bill-cycle "current used" onto calendar month for board display when no UsageMonth yet. */
export function yearMonthFromDate(d: Date): string {
  return currentYearMonth(d);
}
