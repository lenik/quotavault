import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  FileKey,
  Gauge,
  KeyRound,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Account } from '../lib/api';
import { api } from '../lib/api';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';
import { formatTime24 } from '../lib/time';
import { progressFillColor, resolveProviderBg } from '../lib/colorFromName';
import type { AccountSortKey, SortDir } from '../lib/viewSort';
import { ProviderIcon } from './ProviderIcon';
import { UsageSlider } from './UsageSlider';
import { useRowContextMenu, type ContextMenuItem } from './RowContextMenu';
import { computeAccountTotals } from './AccountTotals';
import type { GroupMode } from './GroupByToggle';

async function copyField(
  locale: Locale,
  accountId: string,
  field: 'login' | 'password' | 'apiKey',
  label: string,
) {
  const { value } = await api<{ value: string | null }>(
    `/api/accounts/${accountId}/reveal/${field}`,
    { method: 'POST' },
  );
  if (!value) {
    toast.error(`${label} ${t(locale, 'emptySecret')}`);
    return;
  }
  await navigator.clipboard.writeText(value);
  toast.success(`${t(locale, 'copied')} ${label}`);
}

export function AccountList({
  accounts,
  locale,
  onEdit,
  onUsageChanged,
  onOpenUsage,
  onCheckin,
  showTotals = true,
  groupMode = 'none',
  sortKey = 'alias',
  sortDir = 'asc',
  onSortChange,
}: {
  accounts: Account[];
  locale: Locale;
  onEdit: (a: Account) => void;
  onUsageChanged: () => void;
  onOpenUsage?: (a: Account) => void;
  onCheckin?: (a: Account) => void;
  showTotals?: boolean;
  groupMode?: GroupMode;
  sortKey?: AccountSortKey;
  sortDir?: SortDir;
  onSortChange?: (key: AccountSortKey) => void;
}) {
  const rows = accounts;

  function toggleSort(key: AccountSortKey) {
    onSortChange?.(key);
  }

  async function bump(id: string, delta: number) {
    await api(`/api/accounts/${id}/usage`, {
      method: 'POST',
      json: { mode: 'add', amount: delta },
    });
    onUsageChanged();
  }

  async function setUsed(id: string, amount: number) {
    await api(`/api/accounts/${id}/usage`, {
      method: 'POST',
      json: { mode: 'set', amount },
    });
    onUsageChanged();
  }

  async function deleteAccount(a: Account) {
    if (!confirm(`${t(locale, 'delete')}「${a.displayName}」?`)) return;
    await api(`/api/accounts/${a.id}`, { method: 'DELETE' });
    toast.success(t(locale, 'deleted'));
    onUsageChanged();
  }

  const hideProvider = groupMode === 'provider';
  const hideCategory = groupMode === 'category' || groupMode === 'provider';

  const cols: {
    key: AccountSortKey;
    label: string;
    className?: string;
    align?: 'left' | 'right' | 'center';
  }[] = [
    { key: 'alias', label: t(locale, 'colAlias'), className: 'col-fit' },
    ...(!hideProvider
      ? [
          {
            key: 'provider' as const,
            label: t(locale, 'colProvider'),
            className: 'col-fit hidden max-w-[9rem] md:table-cell',
          },
        ]
      : []),
    ...(!hideCategory
      ? [
          {
            key: 'category' as const,
            label: t(locale, 'colCategory'),
            className: 'col-fit hidden lg:table-cell',
          },
        ]
      : []),
    {
      key: 'subscription',
      label: t(locale, 'colSubscription'),
      className: 'col-fit hidden md:table-cell',
    },
    { key: 'usedPct', label: t(locale, 'colUsedPct'), className: 'col-expand min-w-[8rem]' },
    {
      key: 'countdown',
      label: t(locale, 'colCountdown'),
      className: 'col-fit text-right',
      align: 'right',
    },
    {
      key: 'billDay',
      label: t(locale, 'colBillDay'),
      className: 'col-fit hidden xl:table-cell',
    },
    {
      key: 'expires',
      label: t(locale, 'colStart'),
      className: 'col-fit hidden 2xl:table-cell',
    },
    {
      key: 'urgency',
      label: t(locale, 'colUrgency'),
      className: 'col-fit hidden lg:table-cell',
      align: 'center',
    },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="table-scroll">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              {cols.map((c) => (
                <th
                  key={c.key}
                  className={cn(
                    'table-th sticky top-0 z-10 border-b px-2.5 py-1.5 font-medium',
                    c.align === 'right'
                      ? 'text-right'
                      : c.align === 'center'
                        ? 'text-center'
                        : 'text-left',
                    c.className,
                  )}
                >
                  <button
                    type="button"
                    className={cn(
                      'inline-flex items-center gap-1 hover:text-foreground',
                      c.align === 'right' && 'flex-row-reverse',
                      c.align === 'center' && 'justify-center',
                    )}
                    onClick={() => toggleSort(c.key)}
                  >
                    {c.label}
                    <SortIcon active={sortKey === c.key} dir={sortDir} />
                  </button>
                </th>
              ))}
              <th className="table-th col-fit sticky top-0 z-10 border-b px-2.5 py-1.5 text-right font-medium">
                {t(locale, 'colActions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <AccountRow
                key={a.id}
                a={a}
                locale={locale}
                hideProvider={hideProvider}
                hideCategory={hideCategory}
                onEdit={onEdit}
                onBump={bump}
                onSetUsed={setUsed}
                onDelete={() => void deleteAccount(a)}
                onOpenUsage={onOpenUsage}
                onCheckin={onCheckin}
              />
            ))}
          </tbody>
          {showTotals && rows.length > 0 && (
            <tfoot>
              <TotalsRow accounts={rows} locale={locale} colSpan={cols.length + 1} />
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

function TotalsRow({
  accounts,
  locale,
  colSpan,
}: {
  accounts: Account[];
  locale: Locale;
  colSpan: number;
}) {
  const totals = computeAccountTotals(accounts);
  const feeParts = Object.entries(totals.feesByCurrency)
    .filter(([, v]) => v > 0)
    .map(([cur, v]) => `${cur} ${Math.round(v * 100) / 100}`)
    .join(' · ');
  return (
    <tr className="border-t-2 border-border bg-muted/40 font-medium">
      <td className="px-2.5 py-2" colSpan={colSpan}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            {t(locale, 'totals')}
            <span className="ml-2 text-muted-foreground">({totals.count})</span>
          </span>
          {feeParts ? (
            <span className="font-mono tabular-nums text-muted-foreground">
              {t(locale, 'totalFees')}: {feeParts}
            </span>
          ) : null}
          <span className="font-mono tabular-nums">
            {totals.remaining}
            <span className="text-muted-foreground"> / {totals.quota}</span>
          </span>
          <span className="ml-auto tabular-nums text-muted-foreground">
            {totals.used} {t(locale, 'used')}
          </span>
        </div>
      </td>
    </tr>
  );
}

function BareIcon({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}

function AccountRow({
  a,
  locale,
  hideProvider,
  hideCategory,
  onEdit,
  onBump,
  onSetUsed,
  onDelete,
  onOpenUsage,
  onCheckin,
}: {
  a: Account;
  locale: Locale;
  hideProvider?: boolean;
  hideCategory?: boolean;
  onEdit: (a: Account) => void;
  onBump: (id: string, delta: number) => Promise<void>;
  onSetUsed: (id: string, amount: number) => Promise<void>;
  onDelete: () => void;
  onOpenUsage?: (a: Account) => void;
  onCheckin?: (a: Account) => void;
}) {
  const items: ContextMenuItem[] = [
    { type: 'item', label: t(locale, 'edit'), onSelect: () => onEdit(a) },
    ...(onOpenUsage
      ? [
          {
            type: 'item' as const,
            label: t(locale, 'navUsage'),
            onSelect: () => onOpenUsage(a),
          },
        ]
      : []),
    ...(onCheckin
      ? [
          {
            type: 'item' as const,
            label: t(locale, 'checkin'),
            onSelect: () => onCheckin(a),
          },
        ]
      : []),
    { type: 'sep' },
    {
      type: 'item',
      label: t(locale, 'markUseUp'),
      onSelect: () => void onSetUsed(a.id, a.quotaTotal),
    },
    {
      type: 'item',
      label: t(locale, 'resetUsage'),
      onSelect: () => void onSetUsed(a.id, 0),
    },
    { type: 'sep' },
    { type: 'item', label: t(locale, 'delete'), danger: true, onSelect: onDelete },
  ];
  const { onContextMenu, menu } = useRowContextMenu(items);
  const showLoginTip = Boolean(a.alias && a.login && a.alias !== a.login);

  return (
    <>
      <tr
        className={cn(
          'table-row border-b border-border/70',
          a.cycle.preferUse && 'table-row-prefer',
        )}
        onContextMenu={onContextMenu}
        onDoubleClick={() => onEdit(a)}
      >
        <td className="px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <img
              src={a.avatarIconUrl || a.avatarUrl || a.gravatarUrl || ''}
              alt=""
              className="h-7 w-7 shrink-0 rounded-md object-cover ring-1 ring-border/60"
              referrerPolicy="no-referrer"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex min-w-0 items-center gap-0.5">
                <span className="truncate font-medium">{a.displayName}</span>
                {(a.login || a.loginMasked) && (
                  <BareIcon
                    title={a.login || a.loginMasked || t(locale, 'loginAccount')}
                    onClick={() =>
                      void copyField(locale, a.id, 'login', t(locale, 'loginAccount'))
                    }
                  >
                    <Copy className="h-3 w-3" />
                  </BareIcon>
                )}
                {a.hasPassword && (
                  <BareIcon
                    title={t(locale, 'password')}
                    onClick={() =>
                      void copyField(locale, a.id, 'password', t(locale, 'password'))
                    }
                  >
                    <KeyRound className="h-3 w-3" />
                  </BareIcon>
                )}
                {a.hasApiKey && (
                  <BareIcon
                    title={t(locale, 'apiKey')}
                    onClick={() =>
                      void copyField(locale, a.id, 'apiKey', t(locale, 'apiKey'))
                    }
                  >
                    <FileKey className="h-3 w-3" />
                  </BareIcon>
                )}
              </div>
              {showLoginTip && (
                <span className="truncate text-[10px] text-muted-foreground">{a.login}</span>
              )}
              {a.cycle.preferUse && (
                <span className="w-fit rounded bg-orange-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {t(locale, 'preferBadge')}
                </span>
              )}
            </div>
          </div>
        </td>
        {!hideProvider && (
          <td className="col-fit hidden max-w-[9rem] px-2.5 py-1.5 md:table-cell">
            <span
              className="inline-flex max-w-full items-center gap-1.5 truncate rounded-md px-1.5 py-0.5"
              style={{
                background: resolveProviderBg(
                  a.provider,
                  a.providerColor,
                  a.providerColorDerived,
                ),
              }}
            >
              <ProviderIcon
                name={a.provider}
                color={a.providerColor}
                iconUrl={a.providerIconUrl}
                size={18}
              />
              <span className="truncate">{a.provider || '—'}</span>
            </span>
          </td>
        )}
        {!hideCategory && (
          <td className="col-fit hidden px-2.5 py-1.5 text-muted-foreground lg:table-cell">
            {a.category}
          </td>
        )}
        <td className="col-fit hidden px-2.5 py-1.5 text-muted-foreground md:table-cell">
          {a.subscriptionLabel || a.subscriptionType || '—'}
        </td>
        <td className="col-expand px-2.5 py-1.5">
          <UsageSlider
            used={a.quotaUsed}
            quota={a.quotaTotal}
            color={progressFillColor(a.category, a.categoryColor, a.categoryColorDerived)}
            onCommit={(next) => void onSetUsed(a.id, next)}
            onBump={(delta) => void onBump(a.id, delta)}
          />
        </td>
        <td className="col-fit px-2.5 py-1.5 text-right font-medium tabular-nums">
          {a.countdown}
        </td>
        <td className="col-fit hidden px-2.5 py-1.5 text-muted-foreground xl:table-cell">
          {a.billDay} · {formatTime24(a.billTime)}
          {a.timezone && a.timezone !== 'UTC' ? (
            <span className="ml-1 opacity-70">{a.timezone}</span>
          ) : null}
        </td>
        <td className="col-fit hidden px-2.5 py-1.5 text-muted-foreground 2xl:table-cell">
          {a.startYearMonth ? (
            <span>
              {a.startYearMonth}
              {a.currentPeriod != null ? (
                <span className="ml-1 opacity-70">
                  · {a.currentPeriod}
                  {a.totalPeriods != null ? `/${a.totalPeriods}` : ''}
                </span>
              ) : null}
            </span>
          ) : (
            '—'
          )}
        </td>
        <td className="col-fit hidden px-2.5 py-1.5 text-center font-mono tabular-nums text-muted-foreground lg:table-cell">
          <span className="inline-flex items-center justify-center gap-1.5">
            <span
              className={cn('h-1.5 w-1.5 shrink-0 rounded-full', urgencyDotClass(a.cycle.urgencyScore))}
              aria-hidden
            />
            {Number.isFinite(a.cycle.urgencyScore) ? a.cycle.urgencyScore : '∞'}
          </span>
        </td>
        <td className="col-fit px-2.5 py-1.5">
          <div className="flex flex-wrap items-center justify-end gap-0.5">
            {onOpenUsage && (
              <BareIcon title={t(locale, 'navUsage')} onClick={() => onOpenUsage(a)}>
                <Gauge className="h-3.5 w-3.5" />
              </BareIcon>
            )}
            {onCheckin && (
              <BareIcon title={t(locale, 'checkin')} onClick={() => onCheckin(a)}>
                <Check className="h-3.5 w-3.5" />
              </BareIcon>
            )}
          </div>
        </td>
      </tr>
      {menu}
    </>
  );
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />;
  return dir === 'asc' ? (
    <ArrowUp className="h-3.5 w-3.5 text-primary" />
  ) : (
    <ArrowDown className="h-3.5 w-3.5 text-primary" />
  );
}

function urgencyDotClass(score: number): string {
  if (!Number.isFinite(score)) return 'bg-orange-500';
  if (score >= 2) return 'bg-orange-500';
  if (score >= 0.5) return 'bg-amber-400';
  if (score > 0) return 'bg-emerald-500/80';
  return 'bg-muted-foreground/40';
}
