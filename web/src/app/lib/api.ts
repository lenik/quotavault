const TOKEN_KEY = 'qv_token';

export type QuotaDef = { name: string; unit: string } | null;
export type QuotaKey =
  | 'quota1'
  | 'quota2'
  | 'quota3'
  | 'quota4'
  | 'quota5'
  | 'quota6'
  | 'quota7'
  | 'quota8'
  | 'quota9'
  | 'quota10';

export type User = {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  role: 'admin' | 'user';
  locale: string;
  themeId: string;
  timezone: string;
  hasApiToken: boolean;
  gravatarUrl?: string | null;
  avatarUrl?: string | null;
  avatarIconUrl?: string | null;
};

export type VersionInfo = {
  appVersion: string;
  changelog: Array<{ version: string; date?: string; changes: string[] }>;
};

export type BillCycle = {
  periodStart: string;
  periodEnd: string;
  nextResetAt: string;
  hoursUntilReset: number;
  daysUntilReset: number;
  remaining: number;
  remainingPct: number;
  usedPct: number;
  urgencyScore: number;
  preferUse: boolean;
  expiresAt: string | null;
};

export type Account = {
  id: string;
  alias: string;
  displayName: string;
  category: string;
  categoryId: string | null;
  categoryColor: string | null;
  categoryColorDerived?: boolean;
  provider: string;
  providerId: string | null;
  providerColor: string | null;
  providerColorDerived?: boolean;
  providerIconUrl?: string | null;
  subscriptionTypeId?: string | null;
  subscriptionType?: string | null;
  subscriptionLabel?: string | null;
  subscriptionFee?: number | null;
  subscriptionCurrency?: string | null;
  subscriptionPeriod?: string | null;
  login: string | null;
  loginMasked: string | null;
  apiKeyMasked: string | null;
  hasPassword: boolean;
  hasApiKey: boolean;
  billDay: number;
  billTime: string;
  timezone: string;
  timezoneOverride?: string | null;
  /** YYYY-MM subscription start */
  startYearMonth: string | null;
  currentPeriod: number | null;
  /** null = unlimited (auto-renew) */
  totalPeriods: number | null;
  /** Derived YYYY-MM-DD term end */
  expiresDate: string | null;
  /** ISO = term end at billTime in timezone */
  expiresAt: string | null;
  autoRenew: boolean;
  quotaTotal: number;
  quotaUsed: number;
  quotas?: Record<QuotaKey, number | null>;
  quotaConsumed?: Record<QuotaKey, number>;
  quotaDefs?: QuotaDef[];
  yearMonth?: string;
  notes: string | null;
  /** Effective div tasks (override or provider default). */
  divTasks?: DivTask[];
  divTasksInherited?: boolean;
  providerDivTasks?: DivTask[];
  archived: boolean;
  gravatarUrl?: string;
  avatarUrl?: string;
  avatarIconUrl?: string;
  hasCustomAvatar?: boolean;
  cycle: BillCycle;
  countdown: string;
};

export type DictItem = {
  id: string;
  name: string;
  color: string;
  colorDerived?: boolean;
  iconUrl?: string | null;
  quotaDefs?: QuotaDef[];
  divTasks?: DivTask[];
  sortOrder: number;
  archived: boolean;
  categoryId?: string | null;
  categoryName?: string | null;
};

export type SubscriptionItem = {
  id: string;
  name: string;
  fee: number;
  currency: string;
  billingPeriod: string;
  sortOrder: number;
  archived: boolean;
  providerId?: string | null;
  providerName?: string | null;
  label: string;
};

export type DivCadence = 'daily' | 'weekly' | 'monthly';
export type DivTask = {
  id: string;
  name: string;
  cadence: DivCadence;
  icon: string;
};

export type DivSlotInfo = {
  count: number;
  active: number | null;
};

export type UsageItem = {
  id: string;
  yearMonth: string;
  used: number;
  quotaTotal: number;
  remaining: number;
  usedPct: number;
  quotas?: Record<QuotaKey, number>;
  capacity?: Partial<Record<QuotaKey, number | null>>;
  quotaDefs?: QuotaDef[] | null;
  note: string | null;
  divTasks?: DivTask[];
  divDone?: Record<string, boolean[] | boolean>;
  divSlots?: Record<DivCadence, DivSlotInfo>;
  account: {
    id: string;
    alias: string;
    login?: string | null;
    category: string;
    categoryColor?: string | null;
    categoryColorDerived?: boolean;
    provider: string;
    providerColor?: string | null;
    providerColorDerived?: boolean;
    providerIconUrl?: string | null;
    avatarUrl?: string | null;
    avatarIconUrl?: string | null;
    gravatarUrl?: string | null;
    startYearMonth?: string | null;
    currentPeriod?: number | null;
    totalPeriods?: number | null;
    expiresDate?: string | null;
    subscriptionLabel?: string | null;
  };
};

export type UsageStats = {
  months: {
    yearMonth: string;
    accountCount: number;
    totalUsed: number;
    totalQuota: number;
    remaining: number;
    usedPct: number;
    avgUsed: number;
  }[];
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

export type BreakdownItem = {
  key: string;
  used: number;
  quotaTotal: number;
  remaining: number;
  usedPct: number;
  sharePct: number;
  accountCount: number;
};


export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T = unknown>(
  path: string,
  opts: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const headers = new Headers(opts.headers);
  if (opts.json !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(path, {
    ...opts,
    headers,
    body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, (data as { error?: string }).error || res.statusText);
  }
  return data as T;
}
