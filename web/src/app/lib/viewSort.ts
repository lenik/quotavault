/** Shared list/card sort state persisted per page. */

export type SortDir = 'asc' | 'desc';

export type AccountSortKey =
  | 'alias'
  | 'provider'
  | 'category'
  | 'subscription'
  | 'remaining'
  | 'usedPct'
  | 'countdown'
  | 'billDay'
  | 'expires'
  | 'urgency';

export type UsageSortKey = 'alias' | 'provider' | 'category' | 'usedPct' | 'remaining';

export type DictSortKey = 'name' | 'category' | 'archived' | 'sortOrder';

type SortState<K extends string> = { key: K; dir: SortDir };

function readSort<K extends string>(
  storageKey: string,
  allowed: readonly K[],
  fallback: SortState<K>,
): SortState<K> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as { key?: string; dir?: string };
    const key = allowed.includes(parsed.key as K) ? (parsed.key as K) : fallback.key;
    const dir: SortDir = parsed.dir === 'desc' ? 'desc' : 'asc';
    return { key, dir };
  } catch {
    return fallback;
  }
}

function writeSort<K extends string>(storageKey: string, state: SortState<K>) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

export const ACCOUNT_SORT_KEYS: AccountSortKey[] = [
  'alias',
  'provider',
  'category',
  'subscription',
  'remaining',
  'usedPct',
  'countdown',
  'billDay',
  'expires',
  'urgency',
];

export function loadAccountSort(storageKey: string): SortState<AccountSortKey> {
  return readSort(storageKey, ACCOUNT_SORT_KEYS, { key: 'alias', dir: 'asc' });
}

export function saveAccountSort(storageKey: string, state: SortState<AccountSortKey>) {
  writeSort(storageKey, state);
}

export function loadUsageSort(storageKey: string): SortState<UsageSortKey> {
  return readSort(
    storageKey,
    ['alias', 'provider', 'category', 'usedPct', 'remaining'] as const,
    { key: 'alias', dir: 'asc' },
  );
}

export function saveUsageSort(storageKey: string, state: SortState<UsageSortKey>) {
  writeSort(storageKey, state);
}

export function loadDictSort(storageKey: string): SortState<DictSortKey> {
  return readSort(storageKey, ['name', 'category', 'archived', 'sortOrder'] as const, {
    key: 'name',
    dir: 'asc',
  });
}

export function saveDictSort(storageKey: string, state: SortState<DictSortKey>) {
  writeSort(storageKey, state);
}

export function compareSortValues(
  va: string | number,
  vb: string | number,
  dir: SortDir,
): number {
  let cmp = 0;
  if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
  else cmp = String(va).localeCompare(String(vb));
  return dir === 'asc' ? cmp : -cmp;
}

export function accountSortValue(
  a: {
    displayName?: string;
    alias?: string;
    provider: string;
    category: string;
    subscriptionType?: string | null;
    subscriptionLabel?: string | null;
    billDay?: number;
    billTime?: string;
    startYearMonth?: string | null;
    expiresDate?: string | null;
    expiresAt?: string | null;
    cycle: {
      remaining: number;
      usedPct: number;
      hoursUntilReset: number;
      urgencyScore: number;
      preferUse: boolean;
    };
  },
  key: AccountSortKey,
): string | number {
  switch (key) {
    case 'alias':
      return (a.displayName || a.alias || '').toLowerCase();
    case 'provider':
      return a.provider.toLowerCase();
    case 'category':
      return a.category.toLowerCase();
    case 'subscription':
      return (a.subscriptionType || a.subscriptionLabel || '').toLowerCase();
    case 'remaining':
      return a.cycle.remaining;
    case 'usedPct':
      return a.cycle.usedPct;
    case 'countdown':
      return a.cycle.hoursUntilReset;
    case 'billDay':
      return `${a.billDay ?? 0}${a.billTime ?? ''}`;
    case 'expires':
      return a.startYearMonth || a.expiresDate || a.expiresAt || '';
    case 'urgency':
      return Number.isFinite(a.cycle.urgencyScore)
        ? a.cycle.urgencyScore
        : Number.POSITIVE_INFINITY;
  }
}

export function sortAccounts<T extends Parameters<typeof accountSortValue>[0]>(
  items: T[],
  key: AccountSortKey,
  dir: SortDir,
): T[] {
  const list = [...items];
  list.sort((a, b) => {
    if (key === 'urgency' && a.cycle.preferUse !== b.cycle.preferUse) {
      const prefer = a.cycle.preferUse ? -1 : 1;
      return dir === 'desc' ? prefer : -prefer;
    }
    return compareSortValues(accountSortValue(a, key), accountSortValue(b, key), dir);
  });
  return list;
}

export function toggleSortState<K extends string>(
  prev: { key: K; dir: SortDir },
  nextKey: K,
  ascKeys: readonly K[],
): { key: K; dir: SortDir } {
  if (prev.key === nextKey) {
    return { key: nextKey, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
  }
  return {
    key: nextKey,
    dir: ascKeys.includes(nextKey) ? 'asc' : 'desc',
  };
}
