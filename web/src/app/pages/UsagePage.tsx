import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  FileUp,
  LayoutGrid,
  List,
  RefreshCw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, type UsageItem, type UsageStats } from '../lib/api';
import { ImportModal } from '../components/ImportModal';
import { UsageSlider } from '../components/UsageSlider';
import { useRowContextMenu, type ContextMenuItem } from '../components/RowContextMenu';
import { ProviderIcon } from '../components/ProviderIcon';
import {
  GroupByToggle,
  groupItems,
  parseGroupMode,
  type GroupMode,
} from '../components/GroupByToggle';
import { progressFillColor, resolveProviderBg } from '../lib/colorFromName';
import {
  activeQuotaSlots,
  normalizeQuotaDefs,
  quotaKey,
} from '../lib/quotas';
import {
  compareSortValues,
  loadUsageSort,
  saveUsageSort,
  toggleSortState,
  type UsageSortKey,
} from '../lib/viewSort';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';
import type { SortDir } from '../lib/viewSort';

async function copyLogin(locale: Locale, accountId: string, fallback?: string | null) {
  const { value } = await api<{ value: string | null }>(
    `/api/accounts/${accountId}/reveal/login`,
    { method: 'POST' },
  );
  const text = value || fallback;
  if (!text) {
    toast.error(`${t(locale, 'loginAccount')} ${t(locale, 'emptySecret')}`);
    return;
  }
  await navigator.clipboard.writeText(text);
  toast.success(`${t(locale, 'copied')} ${t(locale, 'loginAccount')}`);
}

type ViewMode = 'cards' | 'list';
const VIEW_KEY = 'qv_usage_view';
const GROUP_KEY = 'qv_usage_group';

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function UsagePage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const accountFilter = searchParams.get('account') || '';
  const [yearMonth, setYearMonth] = useState(thisMonth);
  const [items, setItems] = useState<UsageItem[]>([]);
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [view, setView] = useState<ViewMode>(() =>
    localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards',
  );
  const [groupMode, setGroupMode] = useState<GroupMode>(() =>
    parseGroupMode(localStorage.getItem(GROUP_KEY)),
  );
  const [sort, setSort] = useState(() => loadUsageSort('qv_usage_sort'));
  const ASC_USAGE: UsageSortKey[] = ['alias', 'provider', 'category'];

  const load = useCallback(async () => {
    try {
      const [usage, st] = await Promise.all([
        api<{ items: UsageItem[] }>(`/api/usage?yearMonth=${encodeURIComponent(yearMonth)}`),
        api<{ stats: UsageStats }>(`/api/usage/stats?yearMonth=${encodeURIComponent(yearMonth)}`),
      ]);
      setItems(usage.items);
      setStats(st.stats);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'loadFail'));
    } finally {
      setLoading(false);
    }
  }, [locale, yearMonth]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>([yearMonth, ...(stats?.months.map((m) => m.yearMonth) ?? [])]);
    const d = new Date();
    for (let i = 0; i < 6; i++) {
      const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
      set.add(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
    }
    return [...set].sort().reverse();
  }, [stats, yearMonth]);

  async function setUsed(accountId: string, amount: number) {
    await api('/api/usage', {
      method: 'POST',
      json: { accountId, yearMonth, mode: 'set', amount },
    });
    await load();
  }

  async function deleteAccount(accountId: string, name: string) {
    if (!confirm(`${t(locale, 'delete')}「${name}」?`)) return;
    await api(`/api/accounts/${accountId}`, { method: 'DELETE' });
    toast.success(t(locale, 'deleted'));
    await load();
  }

  const visibleItems = useMemo(() => {
    if (!accountFilter) return items;
    return items.filter((r) => r.account.id === accountFilter);
  }, [items, accountFilter]);

  const sortedItems = useMemo(() => {
    const list = [...visibleItems];
    list.sort((a, b) => {
      const va = usageSortValue(a, sort.key);
      const vb = usageSortValue(b, sort.key);
      return compareSortValues(va, vb, sort.dir);
    });
    return list;
  }, [visibleItems, sort.key, sort.dir]);

  const groups = useMemo(() => {
    return groupItems(
      sortedItems.map((r) => ({
        ...r,
        category: r.account.category,
        provider: r.account.provider,
      })),
      groupMode,
    );
  }, [sortedItems, groupMode]);

  function onSortChange(key: UsageSortKey) {
    setSort((prev) => {
      const next = toggleSortState(prev, key, ASC_USAGE);
      saveUsageSort('qv_usage_sort', next);
      return next;
    });
  }

  const filterAlias =
    visibleItems[0]?.account.alias ||
    items.find((r) => r.account.id === accountFilter)?.account.alias ||
    accountFilter;

  function changeView(mode: ViewMode) {
    setView(mode);
    localStorage.setItem(VIEW_KEY, mode);
  }

  return (
    <div className="mx-auto max-w-6xl px-2.5 py-1.5 sm:px-4">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold tracking-tight">{t(locale, 'usage')}</h1>
          <p className="text-size-meta text-muted-foreground">
            {accountFilter
              ? `${t(locale, 'filteredBy')}: ${filterAlias}`
              : t(locale, 'stats')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-border bg-card p-0.5">
            <button
              type="button"
              title={t(locale, 'cards')}
              onClick={() => changeView('cards')}
              className={cn(
                'rounded-lg p-2 transition',
                view === 'cards'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              title={t(locale, 'list')}
              onClick={() => changeView('list')}
              className={cn(
                'rounded-lg p-2 transition',
                view === 'list'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">{t(locale, 'month')}</span>
            <select
              className="input w-auto py-1.5"
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          {accountFilter && (
            <button
              type="button"
              className="btn-outline gap-1"
              onClick={() => setSearchParams({})}
            >
              <X className="h-3.5 w-3.5" />
              {t(locale, 'clearFilter')}
            </button>
          )}
          <button type="button" className="btn-outline gap-1.5" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            {t(locale, 'refresh')}
          </button>
          <button
            type="button"
            className="btn-outline gap-1.5"
            onClick={() => setImportOpen(true)}
          >
            <FileUp className="h-4 w-4" />
            {t(locale, 'import')}
          </button>
        </div>
      </header>

      {stats && !accountFilter && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label={t(locale, 'totalUsed')} value={String(stats.totals.totalUsed)} />
          <StatCard label={t(locale, 'totalQuota')} value={String(stats.totals.totalQuota)} />
          <StatCard label={t(locale, 'remaining')} value={String(stats.totals.remaining)} />
          <StatCard
            label={t(locale, 'mom')}
            value={
              stats.mom.usedDeltaPct == null
                ? String(stats.mom.usedDelta)
                : `${stats.mom.usedDelta >= 0 ? '+' : ''}${stats.mom.usedDelta} (${stats.mom.usedDeltaPct}%)`
            }
          />
        </div>
      )}

      {!loading && visibleItems.length > 0 && (
        <div className="mb-2">
          <GroupByToggle
            locale={locale}
            value={groupMode}
            onChange={(v) => {
              setGroupMode(v);
              localStorage.setItem(GROUP_KEY, v);
            }}
          />
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center text-muted-foreground">{t(locale, 'loading')}</p>
      ) : visibleItems.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">{t(locale, 'usageEmpty')}</p>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => {
            const sample = g.items[0]?.account;
            return (
            <section key={g.key || 'all'} className="space-y-2">
              {groupMode !== 'none' && (
                <h2 className="text-section-label flex items-center gap-2 px-0.5">
                  {groupMode === 'provider' && sample ? (
                    <ProviderIcon
                      name={g.key || sample.provider}
                      color={sample.providerColor}
                      iconUrl={sample.providerIconUrl}
                      size={18}
                    />
                  ) : null}
                  <span>
                    {g.key || '—'}
                    <span className="ml-2 font-normal text-muted-foreground">
                      ({g.items.length})
                    </span>
                  </span>
                </h2>
              )}
              {view === 'cards' ? (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {g.items.map((row) => (
                    <UsageCard
                      key={row.id}
                      row={row}
                      locale={locale}
                      groupMode={groupMode}
                      onOpenAccount={() =>
                        navigate(`/accounts?account=${encodeURIComponent(row.account.id)}`)
                      }
                      onSetUsed={(amount) => void setUsed(row.account.id, amount)}
                      onUseUp={() => void setUsed(row.account.id, row.quotaTotal)}
                      onReset={() => void setUsed(row.account.id, 0)}
                      onDelete={() =>
                        void deleteAccount(row.account.id, row.account.alias || row.account.id)
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                  <div className="table-scroll">
                    <table className="w-full min-w-[520px] border-collapse text-xs md:min-w-[640px]">
                      <thead>
                        <tr>
                          <UsageSortTh
                            label={t(locale, 'colAlias')}
                            active={sort.key === 'alias'}
                            dir={sort.dir}
                            onClick={() => onSortChange('alias')}
                          />
                          {groupMode !== 'category' && groupMode !== 'provider' && (
                            <UsageSortTh
                              label={t(locale, 'colCategory')}
                              active={sort.key === 'category'}
                              dir={sort.dir}
                              onClick={() => onSortChange('category')}
                              className="hidden sm:table-cell"
                            />
                          )}
                          {groupMode !== 'provider' && (
                            <UsageSortTh
                              label={t(locale, 'colProvider')}
                              active={sort.key === 'provider'}
                              dir={sort.dir}
                              onClick={() => onSortChange('provider')}
                              className="hidden md:table-cell"
                            />
                          )}
                          <UsageSortTh
                            label={t(locale, 'colUsedPct')}
                            active={sort.key === 'usedPct'}
                            dir={sort.dir}
                            onClick={() => onSortChange('usedPct')}
                          />
                        </tr>
                      </thead>
                      <tbody>
                        {g.items.map((row) => (
                          <UsageRow
                            key={row.id}
                            row={row}
                            locale={locale}
                            groupMode={groupMode}
                            onOpenAccount={() =>
                              navigate(
                                `/accounts?account=${encodeURIComponent(row.account.id)}`,
                              )
                            }
                            onSetUsed={(amount) => void setUsed(row.account.id, amount)}
                            onUseUp={() => void setUsed(row.account.id, row.quotaTotal)}
                            onReset={() => void setUsed(row.account.id, 0)}
                            onDelete={() =>
                              void deleteAccount(
                                row.account.id,
                                row.account.alias || row.account.id,
                              )
                            }
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
            );
          })}
        </div>
      )}

      <ImportModal
        open={importOpen}
        kind="usage"
        locale={locale}
        onClose={() => setImportOpen(false)}
        onDone={() => void load()}
      />
    </div>
  );
}

function UsageCard({
  row,
  locale,
  groupMode = 'none',
  onOpenAccount,
  onSetUsed,
  onUseUp,
  onReset,
  onDelete,
}: {
  row: UsageItem;
  locale: Locale;
  groupMode?: GroupMode;
  onOpenAccount: () => void;
  onSetUsed: (amount: number) => void;
  onUseUp: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const items: ContextMenuItem[] = [
    { type: 'item', label: t(locale, 'navAccounts'), onSelect: onOpenAccount },
    { type: 'sep' },
    { type: 'item', label: t(locale, 'markUseUp'), onSelect: onUseUp },
    { type: 'item', label: t(locale, 'resetUsage'), onSelect: onReset },
    { type: 'sep' },
    { type: 'item', label: t(locale, 'delete'), danger: true, onSelect: onDelete },
  ];
  const { onContextMenu, menu } = useRowContextMenu(items);
  const a = row.account;
  const showLoginTip = Boolean(a.alias && a.login && a.alias !== a.login);

  return (
    <>
      <article
        className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-sm"
        onContextMenu={onContextMenu}
      >
        <header className="flex items-start gap-2">
          <img
            src={a.avatarIconUrl || a.avatarUrl || a.gravatarUrl || ''}
            alt=""
            className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-border/60"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-0.5">
              <button
                type="button"
                className="truncate text-left text-sm font-semibold hover:underline"
                title={showLoginTip ? a.login! : undefined}
                onClick={onOpenAccount}
              >
                {a.alias}
              </button>
              {a.login && (
                <button
                  type="button"
                  title={a.login}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => void copyLogin(locale, a.id, a.login)}
                >
                  <Copy className="h-3 w-3" />
                </button>
              )}
            </div>
            {groupMode !== 'provider' && (
              <p
                className="mt-0.5 inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-size-meta"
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
                  size={14}
                />
                <span className="truncate">
                  {[a.provider, groupMode === 'category' ? null : a.category]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </span>
              </p>
            )}
          </div>
        </header>
        <UsageSlider
          used={row.used}
          quota={row.quotaTotal}
          color={progressFillColor(a.category, a.categoryColor, a.categoryColorDerived)}
          onCommit={onSetUsed}
        />
        <QuotaConsumedLines row={row} />
      </article>
      {menu}
    </>
  );
}

function UsageRow({
  row,
  locale,
  groupMode = 'none',
  onOpenAccount,
  onSetUsed,
  onUseUp,
  onReset,
  onDelete,
}: {
  row: UsageItem;
  locale: Locale;
  groupMode?: GroupMode;
  onOpenAccount: () => void;
  onSetUsed: (amount: number) => void;
  onUseUp: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const items: ContextMenuItem[] = [
    { type: 'item', label: t(locale, 'navAccounts'), onSelect: onOpenAccount },
    { type: 'sep' },
    { type: 'item', label: t(locale, 'markUseUp'), onSelect: onUseUp },
    { type: 'item', label: t(locale, 'resetUsage'), onSelect: onReset },
    { type: 'sep' },
    { type: 'item', label: t(locale, 'delete'), danger: true, onSelect: onDelete },
  ];
  const { onContextMenu, menu } = useRowContextMenu(items);
  const a = row.account;
  const showLoginTip = Boolean(a.alias && a.login && a.alias !== a.login);

  return (
    <>
      <tr className="table-row border-b border-border/70" onContextMenu={onContextMenu}>
        <td className="px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <img
              src={a.avatarIconUrl || a.avatarUrl || a.gravatarUrl || ''}
              alt=""
              className="h-7 w-7 shrink-0 rounded-md object-cover ring-1 ring-border/60"
              referrerPolicy="no-referrer"
            />
            <div className="flex min-w-0 items-center gap-0.5">
              <button
                type="button"
                className="truncate font-medium hover:underline"
                title={showLoginTip ? a.login! : undefined}
                onClick={onOpenAccount}
              >
                {a.alias || '—'}
              </button>
              {a.login && (
                <button
                  type="button"
                  title={a.login}
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => void copyLogin(locale, a.id, a.login)}
                >
                  <Copy className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </td>
        {groupMode !== 'category' && groupMode !== 'provider' && (
          <td className="hidden px-2.5 py-1.5 text-muted-foreground sm:table-cell">
            {a.category || '—'}
          </td>
        )}
        {groupMode !== 'provider' && (
          <td className="hidden px-2.5 py-1.5 md:table-cell">
            <span
              className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5"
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
                size={16}
              />
              <span>{a.provider || '—'}</span>
            </span>
          </td>
        )}
        <td className="px-2.5 py-1.5">
          <UsageSlider
            used={row.used}
            quota={row.quotaTotal}
            color={progressFillColor(a.category, a.categoryColor, a.categoryColorDerived)}
            onCommit={onSetUsed}
          />
          <QuotaConsumedLines row={row} />
        </td>
      </tr>
      {menu}
    </>
  );
}

function usageSortValue(row: UsageItem, key: UsageSortKey): string | number {
  switch (key) {
    case 'alias':
      return (row.account.alias || '').toLowerCase();
    case 'provider':
      return (row.account.provider || '').toLowerCase();
    case 'category':
      return (row.account.category || '').toLowerCase();
    case 'usedPct':
      return row.usedPct;
    case 'remaining':
      return row.remaining;
  }
}

function UsageSortTh({
  label,
  active,
  dir,
  onClick,
  className,
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  className?: string;
}) {
  return (
    <th className={cn('table-th border-b px-2.5 py-1.5 text-left', className)}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={onClick}
      >
        {label}
        {!active ? (
          <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />
        ) : dir === 'asc' ? (
          <ArrowUp className="h-3.5 w-3.5 text-primary" />
        ) : (
          <ArrowDown className="h-3.5 w-3.5 text-primary" />
        )}
      </button>
    </th>
  );
}

function QuotaConsumedLines({ row }: { row: UsageItem }) {
  const defs = normalizeQuotaDefs(row.quotaDefs);
  const slots = activeQuotaSlots(defs);
  if (slots.length === 0 || !row.quotas) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
      {slots.map((n) => {
        const def = defs[n - 1]!;
        const k = quotaKey(n);
        const used = row.quotas?.[k] ?? 0;
        const cap = row.capacity?.[k];
        return (
          <span key={k}>
            {def.name}: {used}
            {cap != null ? ` / ${cap}` : ''}
            {def.unit ? ` ${def.unit}` : ''}
          </span>
        );
      })}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-sm">
      <p className="text-size-meta text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-base font-semibold tabular-nums tracking-tight">{value}</p>
    </div>
  );
}
