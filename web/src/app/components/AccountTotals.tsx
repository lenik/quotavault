import type { Account } from '../lib/api';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';

function monthlyFee(a: Account): number {
  const fee = a.subscriptionFee ?? 0;
  const period = a.subscriptionPeriod || 'month';
  if (period === 'year') return fee / 12;
  if (period === 'once') return 0;
  return fee;
}

export function computeAccountTotals(accounts: Account[]) {
  let remaining = 0;
  let used = 0;
  let quota = 0;
  let fees = 0;
  const byCurrency: Record<string, number> = {};
  for (const a of accounts) {
    remaining += a.cycle.remaining;
    used += a.quotaUsed;
    quota += a.quotaTotal;
    const cur = a.subscriptionCurrency || 'USD';
    const m = monthlyFee(a);
    fees += m;
    byCurrency[cur] = (byCurrency[cur] || 0) + m;
  }
  return {
    count: accounts.length,
    remaining: Math.round(remaining * 10) / 10,
    used: Math.round(used * 10) / 10,
    quota: Math.round(quota * 10) / 10,
    feesByCurrency: byCurrency,
  };
}

export function AccountTotalsBar({
  accounts,
  locale,
}: {
  accounts: Account[];
  locale: Locale;
}) {
  const totals = computeAccountTotals(accounts);
  const feeParts = Object.entries(totals.feesByCurrency)
    .filter(([, v]) => v > 0)
    .map(([cur, v]) => `${cur} ${Math.round(v * 100) / 100}`);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-sm">
      <span className="font-semibold">{t(locale, 'totals')}</span>
      <span className="tabular-nums text-muted-foreground">
        {totals.count} {t(locale, 'accountCount')}
      </span>
      <span className="tabular-nums">
        {t(locale, 'totalCredits')}:{' '}
        <span className="font-mono font-medium">
          {totals.remaining} / {totals.quota}
        </span>
        <span className="text-muted-foreground"> ({totals.used} {t(locale, 'used')})</span>
      </span>
      {feeParts.length > 0 && (
        <span className="tabular-nums">
          {t(locale, 'totalFees')}:{' '}
          <span className="font-mono font-medium">{feeParts.join(' · ')}</span>
        </span>
      )}
    </div>
  );
}
