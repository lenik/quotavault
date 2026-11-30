import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { FileUp, LayoutGrid, List, Plus, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type Account, type DictItem, type SubscriptionItem } from '../lib/api';
import { AccountBoard } from '../components/AccountBoard';
import { AccountModal } from '../components/AccountModal';
import { CheckinDialog } from '../components/CheckinDialog';
import { ImportModal } from '../components/ImportModal';
import { GroupByToggle, parseGroupMode, type GroupMode } from '../components/GroupByToggle';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';

type ViewMode = 'cards' | 'list';
const VIEW_KEY = 'qv_accounts_view';
const GROUP_KEY = 'qv_accounts_group';

export function AccountsPage({
  locale,
  userTimezone = 'UTC',
}: {
  locale: Locale;
  userTimezone?: string;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const providerFilter = searchParams.get('provider') || '';
  const categoryFilter = searchParams.get('category') || '';
  const accountFocus = searchParams.get('account') || '';

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<DictItem[]>([]);
  const [providers, setProviders] = useState<DictItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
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
  }, [load]);

  useEffect(() => {
    if (!accountFocus || accounts.length === 0) return;
    const hit = accounts.find((a) => a.id === accountFocus);
    if (!hit) return;
    setEditing(hit);
    setModalOpen(true);
  }, [accountFocus, accounts]);

  function changeView(mode: ViewMode) {
    setView(mode);
    localStorage.setItem(VIEW_KEY, mode);
  }

  const filterLabel = useMemo(() => {
    if (providerFilter) {
      const p = providers.find(
        (x) => x.id === providerFilter || x.name === providerFilter,
      );
      return p?.name || providerFilter;
    }
    if (categoryFilter) {
      const c = categories.find(
        (x) => x.id === categoryFilter || x.name === categoryFilter,
      );
      return c?.name || categoryFilter;
    }
    return null;
  }, [providerFilter, categoryFilter, providers, categories]);

  const visible = useMemo(() => {
    return accounts.filter((a) => {
      if (providerFilter) {
        return a.providerId === providerFilter || a.provider === providerFilter;
      }
      if (categoryFilter) {
        return a.categoryId === categoryFilter || a.category === categoryFilter;
      }
      return true;
    });
  }, [accounts, providerFilter, categoryFilter]);

  return (
    <div className="mx-auto max-w-6xl px-2.5 py-1.5 sm:px-4">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold tracking-tight">{t(locale, 'navAccounts')}</h1>
          <p className="text-size-meta text-muted-foreground">
            {filterLabel
              ? `${t(locale, 'filteredBy')}: ${filterLabel}`
              : t(locale, 'tagline')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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
          {filterLabel && (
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
          <button
            type="button"
            className="btn-primary gap-1.5"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {t(locale, 'addAccount')}
          </button>
        </div>
      </header>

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
        <p className="py-10 text-center text-muted-foreground">{t(locale, 'loading')}</p>
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">{t(locale, 'empty')}</p>
      ) : (
        <AccountBoard
          accounts={visible}
          locale={locale}
          view={view}
          groupMode={groupMode}
          sortStorageKey="qv_accounts_sort"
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
        onClose={() => {
          setModalOpen(false);
          if (accountFocus) {
            const next = new URLSearchParams(searchParams);
            next.delete('account');
            setSearchParams(next, { replace: true });
          }
        }}
        onSaved={() => void load()}
      />
      <CheckinDialog
        open={Boolean(checkin)}
        account={checkin}
        locale={locale}
        onClose={() => setCheckin(null)}
        onSaved={() => void load()}
      />
      <ImportModal
        open={importOpen}
        kind="accounts"
        locale={locale}
        onClose={() => setImportOpen(false)}
        onDone={() => void load()}
      />
    </div>
  );
}
