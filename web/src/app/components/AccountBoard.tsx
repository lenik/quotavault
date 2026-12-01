import { useMemo, useState } from 'react';
import type { Account } from '../lib/api';
import type { Locale } from '../lib/i18n';
import {
  loadAccountSort,
  saveAccountSort,
  sortAccounts,
  toggleSortState,
  type AccountSortKey,
} from '../lib/viewSort';
import { AccountCard } from './AccountCard';
import { AccountList } from './AccountList';
import { AccountTotalsBar } from './AccountTotals';
import { groupItems, type GroupMode } from './GroupByToggle';
import { ProviderIcon } from './ProviderIcon';

const ASC_KEYS: AccountSortKey[] = ['alias', 'provider', 'category', 'subscription', 'billDay'];

export function AccountBoard({
  accounts,
  locale,
  view,
  groupMode,
  sortStorageKey = 'qv_accounts_sort',
  onEdit,
  onUsageChanged,
  onOpenUsage,
  onCheckin,
}: {
  accounts: Account[];
  locale: Locale;
  view: 'cards' | 'list';
  groupMode: GroupMode;
  /** Persist list/card sort across view switches */
  sortStorageKey?: string;
  onEdit: (a: Account) => void;
  onUsageChanged: () => void;
  onOpenUsage: (a: Account) => void;
  onCheckin?: (a: Account) => void;
}) {
  const [sort, setSort] = useState(() => loadAccountSort(sortStorageKey));

  const sorted = useMemo(
    () => sortAccounts(accounts, sort.key, sort.dir),
    [accounts, sort.key, sort.dir],
  );
  const groups = groupItems(sorted, groupMode);
  const sectioned = groupMode !== 'none';

  function onSortChange(key: AccountSortKey) {
    setSort((prev) => {
      const next = toggleSortState(prev, key, ASC_KEYS);
      saveAccountSort(sortStorageKey, next);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <AccountTotalsBar accounts={accounts} locale={locale} />
      {groups.map((g) => {
        const sample = g.items[0];
        return (
          <section key={g.key || 'all'} className="space-y-2">
            {sectioned && (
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
            {view === 'list' ? (
              <AccountList
                accounts={g.items}
                locale={locale}
                groupMode={groupMode}
                sortKey={sort.key}
                sortDir={sort.dir}
                onSortChange={onSortChange}
                onEdit={onEdit}
                onUsageChanged={onUsageChanged}
                onOpenUsage={onOpenUsage}
                onCheckin={onCheckin}
                showTotals={sectioned}
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {g.items.map((a) => (
                  <AccountCard
                    key={a.id}
                    account={a}
                    locale={locale}
                    groupMode={groupMode}
                    onEdit={() => onEdit(a)}
                    onUsageChanged={onUsageChanged}
                    onOpenUsage={() => onOpenUsage(a)}
                    onCheckin={onCheckin ? () => onCheckin(a) : undefined}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
