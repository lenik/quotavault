import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  LayoutGrid,
  List,
  Plus,
  Trash2,
  WalletCards,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, type DictItem } from '../lib/api';
import {
  colorFromName,
  colorFromProviderName,
  resolveDerivedBg,
} from '../lib/colorFromName';
import { ColorDerivedSwatch } from '../components/ColorDerivedSwatch';
import { ProviderIcon } from '../components/ProviderIcon';
import { ProviderDetailDialog } from '../components/ProviderDetailDialog';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';
import {
  loadDictSort,
  saveDictSort,
  toggleSortState,
  type DictSortKey,
  type SortDir,
} from '../lib/viewSort';

type Tab = 'categories' | 'providers';
type ViewMode = 'list' | 'cards';
type SortKey = DictSortKey;
const VIEW_KEY = 'qv_dicts_view';
const SORT_KEY = 'qv_dicts_sort';
const ASC_DICT: DictSortKey[] = ['name', 'category', 'sortOrder'];

export function DictsPage({ locale }: { locale: Locale }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('categories');
  const [view, setView] = useState<ViewMode>(() =>
    localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list',
  );
  const [categories, setCategories] = useState<DictItem[]>([]);
  const [providers, setProviders] = useState<DictItem[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#ec4899');
  const [colorTouched, setColorTouched] = useState(false);
  const [parentCategoryId, setParentCategoryId] = useState('');
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const [detail, setDetail] = useState<DictItem | null>(null);
  const [sort, setSort] = useState(() => loadDictSort(SORT_KEY));
  const sortKey = sort.key;
  const sortDir = sort.dir;

  const load = useCallback(async () => {
    const q = showArchived ? '?all=1' : '';
    const [c, p] = await Promise.all([
      api<{ categories: DictItem[] }>(`/api/dicts/categories${q}`),
      api<{ providers: DictItem[] }>(`/api/dicts/providers${q}`),
    ]);
    setCategories(c.categories);
    setProviders(p.providers);
    setParentCategoryId((prev) => prev || c.categories[0]?.id || '');
    const drafts: Record<string, string> = {};
    for (const item of [...c.categories, ...p.providers]) {
      drafts[item.id] = item.name;
    }
    setDraftNames(drafts);
  }, [showArchived]);

  useEffect(() => {
    void load().catch((err) =>
      toast.error(err instanceof Error ? err.message : t(locale, 'loadFail')),
    );
  }, [load, locale]);

  const items = useMemo(() => {
    const source = tab === 'categories' ? categories : providers;
    const catName = (item: DictItem) =>
      item.categoryName ||
      categories.find((c) => c.id === item.categoryId)?.name ||
      '';
    const sorted = [...source].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'category':
          cmp = catName(a).localeCompare(catName(b));
          break;
        case 'archived':
          cmp = Number(a.archived) - Number(b.archived);
          break;
        case 'sortOrder':
          cmp = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
          break;
        case 'name':
        default:
          cmp = a.name.localeCompare(b.name);
          break;
      }
      if (cmp === 0 && sortKey !== 'name') cmp = a.name.localeCompare(b.name);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [tab, categories, providers, sortKey, sortDir]);

  function changeView(mode: ViewMode) {
    setView(mode);
    localStorage.setItem(VIEW_KEY, mode);
  }

  function toggleSort(key: SortKey) {
    setSort((prev) => {
      const next = toggleSortState(prev, key, ASC_DICT);
      saveDictSort(SORT_KEY, next);
      return next;
    });
  }

  async function add() {
    const n = name.trim();
    if (!n) return;
    try {
      if (tab === 'categories') {
        await api('/api/dicts/categories', {
          method: 'POST',
          json: {
            name: n,
            ...(colorTouched
              ? { color, colorDerived: false }
              : { colorDerived: true }),
          },
        });
      } else {
        if (!parentCategoryId) {
          toast.error(t(locale, 'select'));
          return;
        }
        await api('/api/dicts/providers', {
          method: 'POST',
          json: {
            name: n,
            categoryId: parentCategoryId,
            ...(colorTouched
              ? { color, colorDerived: false }
              : { colorDerived: true }),
          },
        });
      }
      setName('');
      setColorTouched(false);
      if (tab === 'providers') setColor(colorFromProviderName(''));
      toast.success(t(locale, 'created'));
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    }
  }

  async function patchDict(base: string, item: DictItem, body: Record<string, unknown>) {
    try {
      await api(`${base}/${item.id}`, { method: 'PATCH', json: body });
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
      setDraftNames((prev) => ({ ...prev, [item.id]: item.name }));
    }
  }

  async function saveName(base: string, item: DictItem) {
    const next = (draftNames[item.id] ?? item.name).trim();
    if (!next) {
      setDraftNames((prev) => ({ ...prev, [item.id]: item.name }));
      return;
    }
    if (next === item.name) return;
    await patchDict(base, item, { name: next });
    toast.success(t(locale, 'saved'));
  }

  async function removeItem(base: string, item: DictItem) {
    if (!confirm(`${t(locale, 'delete')}「${item.name}」?`)) return;
    try {
      await api(`${base}/${item.id}`, { method: 'DELETE' });
      toast.success(t(locale, 'deleted'));
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    }
  }

  function openAccounts(item: DictItem) {
    if (tab === 'providers') {
      navigate(`/accounts?provider=${encodeURIComponent(item.id)}`);
    } else {
      navigate(`/accounts?category=${encodeURIComponent(item.id)}`);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-3 py-3 sm:px-4">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-base font-semibold tracking-tight">{t(locale, 'dictionaries')}</h1>
          <p className="text-size-meta text-muted-foreground">
            {t(locale, 'categories')} · {t(locale, 'providers')}
          </p>
        </div>
        <div className="flex rounded-xl border border-border bg-card p-0.5">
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
        </div>
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg bg-muted p-0.5">
          {(['categories', 'providers'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                setColorTouched(false);
                setName('');
                if (k === 'categories') setColor('#ec4899');
                if (k === 'providers') setColor(colorFromProviderName('provider'));
              }}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition',
                tab === k ? 'bg-card shadow-sm' : 'text-muted-foreground',
              )}
            >
              {t(locale, k)}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          {t(locale, 'showArchived')}
        </label>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {tab === 'providers' && (
          <select
            className="input w-auto max-w-[10rem]"
            value={parentCategoryId}
            onChange={(e) => setParentCategoryId(e.target.value)}
            title={t(locale, 'category')}
            aria-label={t(locale, 'category')}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        <input
          className="input min-w-[140px] flex-1"
          value={name}
          onChange={(e) => {
            const next = e.target.value;
            setName(next);
            if (!colorTouched) {
              setColor(
                colorFromName(
                  next.trim() || (tab === 'providers' ? 'provider' : 'category'),
                ),
              );
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void add();
          }}
          aria-label={t(locale, 'name')}
          placeholder={t(locale, 'name')}
        />
        <input
          type="color"
          className="h-8 w-10 cursor-pointer rounded-lg border border-border bg-card p-0.5"
          value={color}
          onChange={(e) => {
            setColorTouched(true);
            setColor(e.target.value);
          }}
        />
        <button type="button" className="btn-primary gap-1 shrink-0" onClick={() => void add()}>
          <Plus className="h-3.5 w-3.5" />
          {t(locale, 'add')}
        </button>
      </div>

      {items.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">{t(locale, 'noData')}</p>
      ) : view === 'cards' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const base =
              tab === 'categories' ? '/api/dicts/categories' : '/api/dicts/providers';
            return (
              <article
                key={item.id}
                className={cn(
                  'flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-sm',
                  item.archived && 'opacity-60',
                )}
                onDoubleClick={() => {
                  if (tab === 'providers') setDetail(item);
                }}
              >
                <div className="flex items-start gap-2">
                  {tab === 'providers' ? (
                    <button type="button" onClick={() => setDetail(item)} className="shrink-0">
                      <ProviderIcon
                        name={item.name}
                        color={item.color}
                        iconUrl={item.iconUrl}
                        size={36}
                      />
                    </button>
                  ) : (
                    <span
                      className="h-9 w-9 shrink-0 rounded-lg border border-border"
                      style={{
                        background:
                          resolveDerivedBg(item.name, item.color, item.colorDerived) ||
                          '#ccc',
                      }}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <input
                      className="input h-8 w-full py-1 text-xs font-semibold"
                      value={draftNames[item.id] ?? item.name}
                      onChange={(e) =>
                        setDraftNames((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      onBlur={() => void saveName(base, item)}
                    />
                    {tab === 'providers' && (
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {item.categoryName ||
                          categories.find((c) => c.id === item.categoryId)?.name ||
                          '—'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-auto flex flex-wrap gap-1 border-t border-border pt-2">
                  <button
                    type="button"
                    className="btn-outline gap-1 px-2 py-1 text-[11px]"
                    onClick={() => openAccounts(item)}
                  >
                    <WalletCards className="h-3 w-3" />
                    {t(locale, 'navAccounts')}
                  </button>
                  {tab === 'providers' && (
                    <button
                      type="button"
                      className="btn-ghost px-2 py-1 text-[11px]"
                      onClick={() => setDetail(item)}
                    >
                      {t(locale, 'subscriptions')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-ghost ml-auto px-1.5 py-1 text-[11px] text-red-600"
                    onClick={() => void removeItem(base, item)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="table-scroll">
            <table className="w-full min-w-[520px] border-collapse text-xs">
              <thead>
                <tr>
                  <th className="table-th sticky top-0 z-10 w-10 border-b px-2.5 py-1.5 text-left font-medium">
                    {t(locale, 'color')}
                  </th>
                  <SortTh
                    label={t(locale, 'name')}
                    active={sortKey === 'name'}
                    dir={sortDir}
                    onClick={() => toggleSort('name')}
                  />
                  {tab === 'providers' && (
                    <SortTh
                      label={t(locale, 'category')}
                      active={sortKey === 'category'}
                      dir={sortDir}
                      onClick={() => toggleSort('category')}
                      className="hidden sm:table-cell"
                    />
                  )}
                  <SortTh
                    label={t(locale, 'archive')}
                    active={sortKey === 'archived'}
                    dir={sortDir}
                    onClick={() => toggleSort('archived')}
                    className="hidden md:table-cell"
                  />
                  <th className="table-th sticky top-0 z-10 border-b px-2.5 py-1.5 text-right font-medium">
                    {t(locale, 'colActions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const base =
                    tab === 'categories' ? '/api/dicts/categories' : '/api/dicts/providers';
                  return (
                    <tr
                      key={item.id}
                      className={cn(
                        'table-row border-b border-border/70 last:border-0',
                        item.archived && 'opacity-60',
                      )}
                      onDoubleClick={() => {
                        if (tab === 'providers') setDetail(item);
                      }}
                    >
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-1.5">
                          {tab === 'providers' ? (
                            <button
                              type="button"
                              className="shrink-0"
                              title={t(locale, 'editProvider')}
                              onClick={() => setDetail(item)}
                            >
                              <ProviderIcon
                                name={item.name}
                                color={item.color}
                                iconUrl={item.iconUrl}
                                size={24}
                              />
                            </button>
                          ) : null}
                          <ColorDerivedSwatch
                            locale={locale}
                            name={item.name}
                            color={item.color}
                            colorDerived={item.colorDerived}
                            onPick={(hex) =>
                              void patchDict(base, item, {
                                color: hex,
                                colorDerived: false,
                              })
                            }
                            onUseDerived={() =>
                              void patchDict(base, item, { colorDerived: true })
                            }
                          />
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          className="input h-8 w-full min-w-[8rem] py-1 text-xs font-medium"
                          value={draftNames[item.id] ?? item.name}
                          onChange={(e) =>
                            setDraftNames((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          onBlur={() => void saveName(base, item)}
                        />
                      </td>
                      {tab === 'providers' && (
                        <td className="hidden px-2.5 py-1.5 sm:table-cell">
                          <select
                            className="input h-8 w-full max-w-[10rem] py-1 text-xs"
                            value={item.categoryId || ''}
                            onChange={(e) =>
                              void patchDict(base, item, { categoryId: e.target.value })
                            }
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                      <td className="hidden px-2.5 py-1.5 text-muted-foreground md:table-cell">
                        <button
                          type="button"
                          className="btn-ghost px-2 py-1 text-xs"
                          onClick={() =>
                            void patchDict(base, item, { archived: !item.archived })
                          }
                        >
                          {item.archived ? t(locale, 'restore') : t(locale, 'archive')}
                        </button>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex flex-wrap items-center justify-end gap-0.5">
                          <button
                            type="button"
                            className="btn-outline gap-1 px-2 py-1 text-[11px]"
                            onClick={() => openAccounts(item)}
                            title={t(locale, 'navAccounts')}
                          >
                            <WalletCards className="h-3 w-3" />
                            {t(locale, 'navAccounts')}
                          </button>
                          {tab === 'providers' && (
                            <button
                              type="button"
                              className="btn-ghost px-2 py-1 text-xs"
                              onClick={() => setDetail(item)}
                            >
                              {t(locale, 'subscriptions')}
                            </button>
                          )}
                          <button
                            type="button"
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-red-600 md:hidden"
                            title={item.archived ? t(locale, 'restore') : t(locale, 'archive')}
                            onClick={() =>
                              void patchDict(base, item, { archived: !item.archived })
                            }
                          >
                            {item.archived ? t(locale, 'restore') : t(locale, 'archive')}
                          </button>
                          <button
                            type="button"
                            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-red-600"
                            onClick={() => void removeItem(base, item)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ProviderDetailDialog
        open={Boolean(detail)}
        provider={detail}
        locale={locale}
        onClose={() => setDetail(null)}
        onChanged={() => void load()}
      />
    </div>
  );
}

function SortTh({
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
    <th
      className={cn(
        'table-th sticky top-0 z-10 border-b px-2.5 py-1.5 text-left font-medium',
        className,
      )}
    >
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={onClick}
      >
        {label}
        <SortIcon active={active} dir={dir} />
      </button>
    </th>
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
