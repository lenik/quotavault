import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { LayoutGrid, List, Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { api, type Account, type DictItem, type SubscriptionItem } from '../lib/api';
import { AccountBoard } from '../components/AccountBoard';
import { AccountModal } from '../components/AccountModal';
import { CheckinDialog } from '../components/CheckinDialog';
import { GroupByToggle, parseGroupMode, type GroupMode } from '../components/GroupByToggle';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';

type ViewMode = 'cards' | 'list';
const VIEW_KEY = 'qv_view';
const GROUP_KEY = 'qv_board_group';

export function DashboardPage({
  locale,
  userTimezone = 'UTC',
}: {
  locale: Locale;
  userTimezone?: string;
}) {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<DictItem[]>([]);
  const [providers, setProviders] = useState<DictItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [checkin, setCheckin] = useState<Account | null>(null);
  const [view, setView] = useState<ViewMode>(() =>
    localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards',
  );
  const [groupMode, setGroupMode] = useState<GroupMode>(() =>
    parseGroupMode(localStorage.getItem(GROUP_KEY)),
  );

  const load = useCallback(async () => {
    try {
      const [acc, cats, provs, subs] = await Promise.all([
        api<{ accounts: Account[] }>('/api/accounts'),
        api<{ categories: DictItem[] }>('/api/dicts/categories'),
        api<{ providers: DictItem[] }>('/api/dicts/providers'),
        api<{ subscriptions: SubscriptionItem[] }>('/api/dicts/subscriptions?all=1'),
      ]);
      setAccounts(acc.accounts);
      setCategories(cats.categories);
      setProviders(provs.providers);
      setSubscriptions(subs.subscriptions);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'loadFail'));
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  function changeView(mode: ViewMode) {
    setView(mode);
    localStorage.setItem(VIEW_KEY, mode);
  }

  const categoryNames = useMemo(() => {
    const set = new Set(accounts.map((a) => a.category).filter(Boolean));
    return ['all', ...Array.from(set).sort()];
  }, [accounts]);

  const visible = accounts.filter((a) => filter === 'all' || a.category === filter);
  const preferCount = accounts.filter((a) => a.cycle.preferUse).length;
  const totalRemaining = accounts.reduce((s, a) => s + a.cycle.remaining, 0);

  return (
    <div className="mx-auto flex max-w-6xl flex-col px-3 pb-6 pt-3 sm:px-4">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold tracking-tight">{t(locale, 'navBoard')}</h1>
          <p className="mt-0.5 text-size-meta text-muted-foreground">
            {t(locale, 'sortedByUrgency')}
            {preferCount > 0 ? ` · ${preferCount} ${t(locale, 'preferHint')}` : ''}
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
          <button type="button" className="btn-outline gap-1.5" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline">{t(locale, 'refresh')}</span>
          </button>
          <button
            type="button"
            className="btn-primary gap-1.5"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">{t(locale, 'addAccount')}</span>
          </button>
        </div>
      </header>

      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label={t(locale, 'accountCount')} value={String(accounts.length)} />
        <Stat
          label={t(locale, 'remainingTotal')}
          value={String(Math.round(totalRemaining * 10) / 10)}
        />
        <Stat
          label={t(locale, 'preferUse')}
          value={String(preferCount)}
          accent={preferCount > 0}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {categoryNames.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilter(c)}
            className={`shrink-0 rounded-xl px-3 py-1.5 text-sm transition ${
              filter === c
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            {c === 'all' ? t(locale, 'all') : c}
          </button>
        ))}
      </div>

      {!loading && visible.length > 0 && (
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
        <p className="py-20 text-center text-muted-foreground">{t(locale, 'loading')}</p>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-10">
          <p className="text-muted-foreground">{t(locale, 'empty')}</p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            {t(locale, 'addFirst')}
          </button>
        </div>
      ) : (
        <AccountBoard
          accounts={visible}
          locale={locale}
          view={view}
          groupMode={groupMode}
          sortStorageKey="qv_board_sort"
          onEdit={(a) => {
            setEditing(a);
            setModalOpen(true);
          }}
          onUsageChanged={() => void load()}
          onOpenUsage={(a) => navigate(`/usage?account=${encodeURIComponent(a.id)}`)}
          onCheckin={(a) => setCheckin(a)}
        />
      )}

      <AccountModal
        open={modalOpen}
        account={editing}
        locale={locale}
        categories={categories}
        providers={providers}
        subscriptions={subscriptions}
        userTimezone={userTimezone}
        onClose={() => setModalOpen(false)}
        onSaved={() => void load()}
      />
      <CheckinDialog
        open={Boolean(checkin)}
        account={checkin}
        locale={locale}
        onClose={() => setCheckin(null)}
        onSaved={() => void load()}
      />
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
  className = '',
}: {
  label: string;
  value: string;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-border bg-card p-3 shadow-sm ${className}`}>
      <p className="text-size-meta text-muted-foreground">{label}</p>
      <p
        className={`mt-1 font-mono text-2xl font-semibold tracking-tight ${
          accent ? 'text-orange-600' : 'text-color-heading'
        }`}
      >
        {value}
      </p>
    </div>
  );
}
