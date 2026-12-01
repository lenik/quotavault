import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Copy,
  FileUp,
  Layers,
  LayoutGrid,
  List,
  RefreshCw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, type UsageItem, type UsageStats } from '../lib/api';
import { ImportModal } from '../components/ImportModal';
import { UsageDetailPane } from '../components/UsageDetailPane';
import { UsageEditDialog } from '../components/UsageEditDialog';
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
import { divDoneSlots, faIconClass } from '../lib/divTasks';
import {
  normalizeQuotaDefs,
  quotaKey,
  visibleUsageQuotaSlots,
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
  const [editRow, setEditRow] = useState<UsageItem | null>(null);
  const [view, setView] = useState<ViewMode>(() =>
    localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards',
  );
  const [groupMode, setGroupMode] = useState<GroupMode>(() =>
    parseGroupMode(localStorage.getItem(GROUP_KEY)),
  );
  const [sort, setSort] = useState(() => loadUsageSort('qv_usage_sort'));
  /** Per usage-row div-task expand; missing key => expanded (default). */
  const [divOpen, setDivOpen] = useState<Record<string, boolean>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [logTick, setLogTick] = useState(0);
  type UndoEntry =
    | { type: 'used'; accountId: string; used: number }
    | { type: 'div'; accountId: string; taskId: string; slot: number; done: boolean };
  const undoStackRef = useRef<UndoEntry[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const ASC_USAGE: UsageSortKey[] = ['alias', 'provider', 'category'];

  function isTypingTarget(el: EventTarget | null): boolean {
    if (!(el instanceof HTMLElement)) return false;
    if (el.isContentEditable) return true;
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
    if (el instanceof HTMLInputElement) {
      const type = (el.type || 'text').toLowerCase();
      return ![
        'button',
        'checkbox',
        'radio',
        'range',
        'file',
        'submit',
        'reset',
        'color',
        'hidden',
      ].includes(type);
    }
    return false;
  }

  function bumpLog() {
    setLogTick((n) => n + 1);
  }

  /** Toggle detail pane from non-interactive row chrome (not slider/buttons/inputs). */
  function selectFromRowClick(e: React.MouseEvent, rowId: string) {
    const el = e.target as HTMLElement | null;
    if (
      el?.closest(
        'button, a, input, textarea, select, label, [data-usage-interactive], [contenteditable="true"]',
      )
    ) {
      return;
    }
    setSelectedId((cur) => (cur === rowId ? null : rowId));
  }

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

  const setUsed = useCallback(
    async (accountId: string, amount: number, opts?: { fromUndo?: boolean }) => {
      if (!opts?.fromUndo) {
        const prev = itemsRef.current.find((r) => r.account.id === accountId);
        if (prev) {
          undoStackRef.current.push({ type: 'used', accountId, used: prev.used });
        }
      }
      await api('/api/usage', {
        method: 'POST',
        json: {
          accountId,
          yearMonth,
          mode: 'set',
          amount,
          undo: Boolean(opts?.fromUndo),
        },
      });
      bumpLog();
      await load();
    },
    [load, yearMonth],
  );

  const applyDiv = useCallback(
    async (
      accountId: string,
      taskId: string,
      slot: number,
      done: boolean,
      opts?: { fromUndo?: boolean; rowId?: string },
    ) => {
      if (!opts?.fromUndo) {
        const row = itemsRef.current.find(
          (r) => r.account.id === accountId || r.id === opts?.rowId,
        );
        const task = row?.divTasks?.find((d) => d.id === taskId);
        const count = row?.divSlots?.[task?.cadence || 'monthly']?.count ?? 1;
        const prevSlots = divDoneSlots(row?.divDone, taskId, count);
        undoStackRef.current.push({
          type: 'div',
          accountId,
          taskId,
          slot,
          done: Boolean(prevSlots[slot]),
        });
      }
      await api('/api/usage/div', {
        method: 'POST',
        json: {
          accountId,
          yearMonth,
          taskId,
          slot,
          done,
          undo: Boolean(opts?.fromUndo),
        },
      });
      bumpLog();
      const row = itemsRef.current.find((r) => r.account.id === accountId);
      if (row) {
        const task = row.divTasks?.find((d) => d.id === taskId);
        const count = row.divSlots?.[task?.cadence || 'monthly']?.count ?? 1;
        const nextSlots = divDoneSlots(row.divDone, taskId, count);
        nextSlots[slot] = done;
        setItems((prev) =>
          prev.map((r) =>
            r.account.id === accountId
              ? { ...r, divDone: { ...(r.divDone || {}), [taskId]: nextSlots } }
              : r,
          ),
        );
      } else {
        await load();
      }
    },
    [load, yearMonth],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isZ = e.key.toLowerCase() === 'z' || e.code === 'KeyZ';
      if (!(e.ctrlKey || e.metaKey) || !isZ || e.shiftKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const snap = undoStackRef.current.pop();
      if (!snap) return;
      e.preventDefault();
      e.stopPropagation();
      void (async () => {
        try {
          if (snap.type === 'used') {
            await setUsed(snap.accountId, snap.used, { fromUndo: true });
          } else {
            await applyDiv(snap.accountId, snap.taskId, snap.slot, snap.done, {
              fromUndo: true,
            });
          }
          toast.success(t(locale, 'undoUsage'));
        } catch (err) {
          toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
        }
      })();
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [locale, setUsed, applyDiv]);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (!selectedId) return;
      const el = e.target as HTMLElement | null;
      if (!el) return;
      if (
        el.closest(
          '[data-usage-item], [data-usage-detail], [data-usage-keep], [role="dialog"], .fixed.inset-0',
        )
      ) {
        return;
      }
      setSelectedId(null);
    }
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [selectedId]);

  async function deleteAccount(accountId: string, name: string) {
    if (!confirm(`${t(locale, 'delete')}「${name}」?`)) return;
    await api(`/api/accounts/${accountId}`, { method: 'DELETE' });
    toast.success(t(locale, 'deleted'));
    await load();
  }

  async function toggleDiv(
    row: UsageItem,
    taskId: string,
    slot: number,
    done: boolean,
  ) {
    try {
      await applyDiv(row.account.id, taskId, slot, done, { rowId: row.id });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    }
  }

  const visibleItems = useMemo(() => {
    if (!accountFilter) return items;
    return items.filter((r) => r.account.id === accountFilter);
  }, [items, accountFilter]);

  const selectedRow = useMemo(
    () => visibleItems.find((r) => r.id === selectedId) ?? null,
    [visibleItems, selectedId],
  );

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

  const showDivCol = useMemo(
    () => visibleItems.some((r) => (r.divTasks?.length ?? 0) > 0),
    [visibleItems],
  );

  function isDivOpen(rowId: string) {
    return divOpen[rowId] !== false;
  }

  function toggleDivOpen(rowId: string) {
    setDivOpen((prev) => ({ ...prev, [rowId]: !(prev[rowId] !== false) }));
  }

  function setAllDivOpen(open: boolean) {
    const next: Record<string, boolean> = {};
    for (const r of visibleItems) {
      if ((r.divTasks?.length ?? 0) > 0) next[r.id] = open;
    }
    setDivOpen(next);
  }

  const allDivOpen =
    showDivCol &&
    visibleItems
      .filter((r) => (r.divTasks?.length ?? 0) > 0)
      .every((r) => isDivOpen(r.id));

  function changeView(mode: ViewMode) {
    setView(mode);
    localStorage.setItem(VIEW_KEY, mode);
  }

  return (
    <div className="px-2.5 py-1.5 sm:px-4">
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

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1">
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
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {g.items.map((row) => (
                    <UsageCard
                      key={row.id}
                      row={row}
                      locale={locale}
                      groupMode={groupMode}
                      selected={selectedId === row.id}
                      onSelect={(e) => selectFromRowClick(e, row.id)}
                      onOpenAccount={() =>
                        navigate(`/accounts?account=${encodeURIComponent(row.account.id)}`)
                      }
                      onEdit={() => setEditRow(row)}
                      onToggleDiv={(taskId, slot, done) =>
                        void toggleDiv(row, taskId, slot, done)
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
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr>
                          <UsageSortTh
                            label={t(locale, 'colAlias')}
                            active={sort.key === 'alias'}
                            dir={sort.dir}
                            onClick={() => onSortChange('alias')}
                            className="col-fit"
                          />
                          {groupMode !== 'category' && groupMode !== 'provider' && (
                            <UsageSortTh
                              label={t(locale, 'colCategory')}
                              active={sort.key === 'category'}
                              dir={sort.dir}
                              onClick={() => onSortChange('category')}
                              className="col-fit hidden sm:table-cell"
                            />
                          )}
                          {groupMode !== 'provider' && (
                            <UsageSortTh
                              label={t(locale, 'colProvider')}
                              active={sort.key === 'provider'}
                              dir={sort.dir}
                              onClick={() => onSortChange('provider')}
                              className="col-fit hidden max-w-[8rem] md:table-cell"
                            />
                          )}
                          <UsageSortTh
                            label={t(locale, 'colUsedPct')}
                            active={sort.key === 'usedPct'}
                            dir={sort.dir}
                            onClick={() => onSortChange('usedPct')}
                            className="col-expand min-w-[8rem]"
                          />
                          {showDivCol && (
                            <th className="table-th col-fit border-b px-1.5 py-1.5 text-left">
                              <button
                                type="button"
                                title={
                                  allDivOpen
                                    ? t(locale, 'collapseDivTasks')
                                    : t(locale, 'expandDivTasks')
                                }
                                aria-label={
                                  allDivOpen
                                    ? t(locale, 'collapseDivTasks')
                                    : t(locale, 'expandDivTasks')
                                }
                                aria-expanded={allDivOpen}
                                onClick={() => setAllDivOpen(!allDivOpen)}
                                className="inline-flex items-center justify-center rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                {allDivOpen ? (
                                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                                )}
                              </button>
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {g.items.map((row) => (
                          <UsageRow
                            key={row.id}
                            row={row}
                            locale={locale}
                            groupMode={groupMode}
                            showDivCol={showDivCol}
                            divExpanded={isDivOpen(row.id)}
                            onToggleDivExpand={() => toggleDivOpen(row.id)}
                            selected={selectedId === row.id}
                            onSelect={(e) => selectFromRowClick(e, row.id)}
                            onOpenAccount={() =>
                              navigate(
                                `/accounts?account=${encodeURIComponent(row.account.id)}`,
                              )
                            }
                            onEdit={() => setEditRow(row)}
                            onToggleDiv={(taskId, slot, done) =>
                              void toggleDiv(row, taskId, slot, done)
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
      </div>

      {selectedRow && (
        <UsageDetailPane
          row={selectedRow}
          locale={locale}
          yearMonth={yearMonth}
          refreshKey={logTick}
          onClose={() => setSelectedId(null)}
          onChanged={() => {
            bumpLog();
            undoStackRef.current = [];
            void load();
          }}
        />
      )}
      </div>

      <UsageEditDialog
        open={Boolean(editRow)}
        row={editRow}
        locale={locale}
        yearMonth={yearMonth}
        onClose={() => setEditRow(null)}
        onSaved={() => {
          if (editRow) {
            undoStackRef.current.push({
              type: 'used',
              accountId: editRow.account.id,
              used: editRow.used,
            });
          }
          bumpLog();
          void load();
        }}
      />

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
  selected = false,
  onSelect,
  onOpenAccount,
  onEdit,
  onToggleDiv,
  onSetUsed,
  onUseUp,
  onReset,
  onDelete,
}: {
  row: UsageItem;
  locale: Locale;
  groupMode?: GroupMode;
  selected?: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onOpenAccount: () => void;
  onEdit: () => void;
  onToggleDiv: (taskId: string, slot: number, done: boolean) => void;
  onSetUsed: (amount: number) => void;
  onUseUp: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const items: ContextMenuItem[] = [
    { type: 'item', label: t(locale, 'editUsage'), onSelect: onEdit },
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
        data-usage-item=""
        className={cn(
          'flex flex-col gap-2 rounded-xl border bg-card p-3 shadow-sm transition',
          selected ? 'border-primary ring-1 ring-primary/40' : 'border-border',
        )}
        onClick={onSelect}
        onContextMenu={onContextMenu}
        onDoubleClick={onEdit}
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
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenAccount();
                }}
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
            {showLoginTip && (
              <p className="truncate text-[11px] text-muted-foreground">{a.login}</p>
            )}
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
        <div className="flex w-full flex-col gap-1">
          <UsageSlider
            used={row.used}
            quota={row.quotaTotal}
            color={progressFillColor(a.category, a.categoryColor, a.categoryColorDerived)}
            onCommit={onSetUsed}
          />
          <DivTaskToggles row={row} locale={locale} onToggle={onToggleDiv} />
        </div>
        <QuotaConsumedLines row={row} />
        {(a.startYearMonth || a.currentPeriod != null || a.expiresDate) && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-size-caption text-muted-foreground">
            <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
              {a.startYearMonth ? (
                <span
                  className="inline-flex items-center gap-1"
                  title={t(locale, 'startYearMonth')}
                >
                  <Calendar className="h-3 w-3 opacity-70" aria-hidden />
                  {a.startYearMonth}
                </span>
              ) : null}
              {a.currentPeriod != null ? (
                <span
                  className="inline-flex items-center gap-1"
                  title={t(locale, 'currentPeriod')}
                >
                  <Layers className="h-3 w-3 opacity-70" aria-hidden />
                  {a.currentPeriod}
                  {a.totalPeriods != null ? `/${a.totalPeriods}` : ''}
                </span>
              ) : null}
            </span>
            {a.expiresDate ? (
              <span
                className="inline-flex items-center gap-1 tabular-nums"
                title={t(locale, 'expiresAt')}
              >
                <CalendarClock className="h-3 w-3 opacity-70" aria-hidden />
                {a.expiresDate}
              </span>
            ) : null}
          </div>
        )}
      </article>
      {menu}
    </>
  );
}

function UsageRow({
  row,
  locale,
  groupMode = 'none',
  showDivCol = false,
  divExpanded = true,
  onToggleDivExpand,
  selected = false,
  onSelect,
  onOpenAccount,
  onEdit,
  onToggleDiv,
  onSetUsed,
  onUseUp,
  onReset,
  onDelete,
}: {
  row: UsageItem;
  locale: Locale;
  groupMode?: GroupMode;
  showDivCol?: boolean;
  divExpanded?: boolean;
  onToggleDivExpand?: () => void;
  selected?: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onOpenAccount: () => void;
  onEdit: () => void;
  onToggleDiv: (taskId: string, slot: number, done: boolean) => void;
  onSetUsed: (amount: number) => void;
  onUseUp: () => void;
  onReset: () => void;
  onDelete: () => void;
}) {
  const items: ContextMenuItem[] = [
    { type: 'item', label: t(locale, 'editUsage'), onSelect: onEdit },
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
  const tasks = row.divTasks || [];
  const hasDivs = showDivCol && tasks.length > 0;
  const showCat = groupMode !== 'category' && groupMode !== 'provider';
  const showProv = groupMode !== 'provider';
  const divRows = hasDivs && divExpanded ? tasks : [];

  return (
    <>
      <tr
        data-usage-item=""
        className={cn(
          'table-row',
          selected && 'bg-primary/5',
          divRows.length > 0
            ? 'border-b border-border/25'
            : 'border-b border-border/70',
        )}
        onClick={onSelect}
        onContextMenu={onContextMenu}
        onDoubleClick={onEdit}
      >
        <td className="col-fit px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <img
              src={a.avatarIconUrl || a.avatarUrl || a.gravatarUrl || ''}
              alt=""
              className="h-7 w-7 shrink-0 rounded-md object-cover ring-1 ring-border/60"
              referrerPolicy="no-referrer"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex min-w-0 items-center gap-0.5">
                <button
                  type="button"
                  className="truncate font-medium hover:underline"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenAccount();
                  }}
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
              {showLoginTip && (
                <span className="truncate text-[10px] text-muted-foreground">{a.login}</span>
              )}
            </div>
          </div>
        </td>
        {showCat && (
          <td className="col-fit hidden px-2.5 py-1.5 text-muted-foreground sm:table-cell">
            {a.category || '—'}
          </td>
        )}
        {showProv && (
          <td className="col-fit hidden max-w-[8rem] px-2.5 py-1.5 md:table-cell">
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
                size={16}
              />
              <span className="truncate">{a.provider || '—'}</span>
            </span>
          </td>
        )}
        <td className="col-expand px-2.5 py-1.5">
          <UsageSlider
            used={row.used}
            quota={row.quotaTotal}
            color={progressFillColor(a.category, a.categoryColor, a.categoryColorDerived)}
            onCommit={onSetUsed}
          />
          <QuotaConsumedLines row={row} />
        </td>
        {showDivCol && (
          <td className="col-fit px-1.5 py-1.5 align-middle">
            {hasDivs ? (
              <button
                type="button"
                title={
                  divExpanded
                    ? t(locale, 'collapseDivTasks')
                    : t(locale, 'expandDivTasks')
                }
                aria-label={
                  divExpanded
                    ? t(locale, 'collapseDivTasks')
                    : t(locale, 'expandDivTasks')
                }
                aria-expanded={divExpanded}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleDivExpand?.();
                }}
                className="inline-flex items-center justify-center rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {divExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                )}
              </button>
            ) : null}
          </td>
        )}
      </tr>
      {divRows.map((task, idx) => {
        const slotInfo = row.divSlots?.[task.cadence] ?? {
          count: task.cadence === 'weekly' ? 4 : 1,
          active: null,
        };
        const slots = divDoneSlots(row.divDone, task.id, slotInfo.count);
        const last = idx === divRows.length - 1;
        return (
          <tr
            key={`${row.id}-div-${task.id}`}
            data-usage-item=""
            className={cn(
              'table-row bg-muted/15',
              selected && 'bg-primary/5',
              last ? 'border-b border-border/70' : 'border-b border-border/20',
            )}
            onClick={onSelect}
          >
            <td className="col-fit px-2.5 py-1" aria-hidden />
            {showCat && (
              <td
                className="col-fit hidden px-2.5 py-1 sm:table-cell"
                aria-hidden
              />
            )}
            {showProv && (
              <td
                className="col-fit hidden max-w-[8rem] px-2.5 py-1 md:table-cell"
                aria-hidden
              />
            )}
            <td className="col-expand px-2.5 py-1">
              <div
                data-usage-interactive=""
                className="flex min-w-0 items-center gap-1.5 text-[11px]"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="shrink-0 font-medium text-muted-foreground">
                  {task.name}:
                </span>
                <DivSlotButtons
                  locale={locale}
                  taskName={task.name}
                  icon={task.icon}
                  slots={slots}
                  active={slotInfo.active}
                  onToggle={(slot, done) => onToggleDiv(task.id, slot, done)}
                />
              </div>
            </td>
            {showDivCol && <td className="col-fit px-1.5 py-1" aria-hidden />}
          </tr>
        );
      })}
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
  const slots = visibleUsageQuotaSlots({
    capacity: row.capacity,
    quotas: row.quotas,
  });
  if (slots.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
      {slots.map((n) => {
        const def = defs[n - 1];
        const k = quotaKey(n);
        const used = row.quotas?.[k] ?? 0;
        const cap = row.capacity?.[k];
        const label = def?.name || k;
        return (
          <span key={k}>
            {label}: {used}
            {cap != null ? ` / ${cap}` : ''}
            {def?.unit ? ` ${def.unit}` : ''}
          </span>
        );
      })}
    </div>
  );
}

function DivSlotButtons({
  locale,
  taskName,
  icon,
  slots,
  active,
  onToggle,
}: {
  locale: Locale;
  taskName: string;
  icon: string;
  slots: boolean[];
  active: number | null;
  onToggle: (slot: number, done: boolean) => void;
}) {
  return (
    <span className="flex flex-wrap items-center gap-0.5">
      {slots.map((done, slot) => {
        const isActive = active === slot;
        return (
          <button
            key={slot}
            type="button"
            title={
              isActive
                ? `${taskName} · ${slot + 1}/${slots.length}`
                : `${taskName} · ${slot + 1}/${slots.length} (${t(locale, 'divToggleNeedCtrl')})`
            }
            aria-pressed={done}
            aria-current={isActive ? 'true' : undefined}
            onClick={(e) => {
              e.stopPropagation();
              if (!isActive && !(e.ctrlKey || e.metaKey)) {
                toast.message(t(locale, 'divToggleNeedCtrl'));
                return;
              }
              onToggle(slot, !done);
            }}
            className={cn(
              'inline-flex h-5 min-w-5 items-center justify-center rounded px-0.5 text-[12px] transition',
              done
                ? 'text-primary'
                : 'text-muted-foreground/40 hover:text-muted-foreground',
              isActive &&
                'underline decoration-2 underline-offset-[5px] decoration-foreground/70',
              !isActive && 'opacity-80',
            )}
          >
            <i className={faIconClass(icon)} aria-hidden />
          </button>
        );
      })}
    </span>
  );
}

function DivTaskToggles({
  row,
  locale,
  onToggle,
}: {
  row: UsageItem;
  locale: Locale;
  onToggle: (taskId: string, slot: number, done: boolean) => void;
}) {
  const tasks = row.divTasks || [];
  if (tasks.length === 0) return null;
  return (
    <div className="flex w-full flex-col gap-0.5">
      {tasks.map((task) => {
        const slotInfo = row.divSlots?.[task.cadence] ?? {
          count: task.cadence === 'weekly' ? 4 : 1,
          active: null,
        };
        const slots = divDoneSlots(row.divDone, task.id, slotInfo.count);
        return (
          <div
            key={task.id}
            className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-x-1.5 text-[11px]"
          >
            <span className="truncate pt-0.5 font-medium text-muted-foreground">
              {task.name}:
            </span>
            <DivSlotButtons
              locale={locale}
              taskName={task.name}
              icon={task.icon}
              slots={slots}
              active={slotInfo.active}
              onToggle={(slot, done) => onToggle(task.id, slot, done)}
            />
          </div>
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
