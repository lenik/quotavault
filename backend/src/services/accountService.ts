import { prisma } from '../lib/prisma.js';
import { encryptSecret, decryptSecret, hintFromSecret } from '../lib/crypto.js';
import {
  billPeriodYearMonth,
  computeCycle,
  computeSubscriptionProgress,
  compareByUrgency,
  formatCountdown,
  normalizeTimezone,
  normalizeYearMonth,
  startYearMonthFromPeriod,
  type BillCycleSnapshot,
} from '../lib/billCycle.js';
import {
  parseDivTasks,
  resolveDivTasks,
  serializeDivTasks,
  type DivTask,
} from '../lib/divTasks.js';
import {
  parseQuotaDefsJson,
  parseQuotaInput,
  quotaKey,
  readQuotaUsed,
  readQuotaValues,
  QUOTA_SLOTS,
  type QuotaDefs,
  type QuotaKey,
} from '../lib/quotas.js';
import { resolveCategoryId, resolveProviderId, ensureDefaultDicts } from './dictService.js';
import {
  adjustMonthlyUsage,
  checkinMonthlyUsage,
  ensureCurrentMonthRows,
  usageForAccounts,
} from './usageService.js';
import { currentYearMonth } from '../lib/usageStats.js';
import { gravatarUrl } from '../lib/gravatar.js';
import { defaultProviderIconUrl } from '../lib/providerIcons.js';
import { formatSubscriptionLabel } from './dictService.js';

export type AccountPublic = {
  id: string;
  alias: string;
  /** alias if set, otherwise plaintext login */
  displayName: string;
  category: string;
  categoryId: string | null;
  categoryColor: string | null;
  categoryColorDerived?: boolean;
  provider: string;
  providerId: string | null;
  providerColor: string | null;
  providerColorDerived?: boolean;
  providerIconUrl: string | null;
  subscriptionTypeId: string | null;
  subscriptionType: string | null;
  subscriptionLabel: string | null;
  subscriptionFee: number | null;
  subscriptionCurrency: string | null;
  subscriptionPeriod: string | null;
  /** Plaintext login — shown and edited directly (not masked). */
  login: string | null;
  loginMasked: string | null;
  apiKeyMasked: string | null;
  hasPassword: boolean;
  hasApiKey: boolean;
  billDay: number;
  billTime: string;
  /** Effective timezone (account override or user default) */
  timezone: string;
  /** Explicit account override; null = inherit user default */
  timezoneOverride: string | null;
  /** YYYY-MM subscription start */
  startYearMonth: string | null;
  /** 1-based period index (from start + plan) */
  currentPeriod: number | null;
  /** null = unlimited (auto-renew) */
  totalPeriods: number | null;
  /** Derived YYYY-MM-DD term end */
  expiresDate: string | null;
  /** ISO instant = term end at billTime in timezone */
  expiresAt: string | null;
  autoRenew: boolean;
  quotaTotal: number;
  /** Current calendar-month used (from UsageMonth). */
  quotaUsed: number;
  /** Approx capacity quota1..quota10 */
  quotas: Record<QuotaKey, number | null>;
  /** Consumed quota1..quota10 for current month */
  quotaConsumed: Record<QuotaKey, number>;
  /** Provider-defined labels/units */
  quotaDefs: QuotaDefs;
  yearMonth: string;
  notes: string | null;
  /** Effective div tasks (account override or provider default). */
  divTasks: DivTask[];
  /** True when using provider defaults (account.divTasks is unset). */
  divTasksInherited: boolean;
  /** Provider defaults (for UI). */
  providerDivTasks: DivTask[];
  archived: boolean;
  gravatarUrl: string;
  avatarUrl: string;
  avatarIconUrl: string;
  hasCustomAvatar: boolean;
  cycle: BillCycleSnapshot;
  countdown: string;
  secrets?: {
    login: string | null;
    password: string | null;
    apiKey: string | null;
  };
};

type AccountRow = {
  id: number;
  code: string;
  alias: string;
  loginEnc: string | null;
  passwordEnc: string | null;
  apiKeyEnc: string | null;
  loginHint: string | null;
  apiKeyHint: string | null;
  avatarOriginal: string | null;
  avatarIcon: string | null;
  billDay: number;
  billTime: string;
  timezone?: string | null;
  startYearMonth?: string | null;
  autoRenew?: boolean | null;
  quotaTotal: number;
  quota1?: number | null;
  quota2?: number | null;
  quota3?: number | null;
  quota4?: number | null;
  quota5?: number | null;
  quota6?: number | null;
  quota7?: number | null;
  quota8?: number | null;
  quota9?: number | null;
  quota10?: number | null;
  notes: string | null;
  divTasks?: string | null;
  archived: boolean;
  updatedAt?: Date;
  category: { code: string; name: string; color: string; colorDerived?: boolean } | null;
  provider: {
    code: string;
    name: string;
    color: string;
    colorDerived?: boolean;
    icon?: string | null;
    quotaDefs?: string | null;
    divTasks?: string | null;
    updatedAt?: Date;
  } | null;
  subscriptionType: {
    code: string;
    name: string;
    fee: number;
    currency: string;
    billingPeriod: string;
  } | null;
};

function toPublic(
  row: AccountRow,
  used: number,
  yearMonth: string,
  opts?: {
    includeSecrets?: boolean;
    userTimezone?: string | null;
    quotaConsumed?: Record<QuotaKey, number>;
  },
): AccountPublic {
  const override = row.timezone?.trim() || null;
  const timezone = normalizeTimezone(override || opts?.userTimezone || 'UTC');
  const startYearMonth = normalizeYearMonth(row.startYearMonth);
  const autoRenew = row.autoRenew !== false;
  const billingPeriod = row.subscriptionType?.billingPeriod ?? 'month';
  const progress = computeSubscriptionProgress({
    startYearMonth,
    billingPeriod,
    autoRenew,
    billDay: row.billDay,
    billTime: row.billTime,
    timezone,
  });
  const cycle = computeCycle({
    billDay: row.billDay,
    billTime: row.billTime,
    timezone,
    startYearMonth,
    billingPeriod,
    autoRenew,
    quotaTotal: row.quotaTotal,
    quotaUsed: used,
  });
  const quotas = readQuotaValues(row);
  const quotaConsumed = opts?.quotaConsumed ?? readQuotaUsed({});
  const quotaDefs = parseQuotaDefsJson(row.provider?.quotaDefs);

  let loginPlain: string | null = null;
  try {
    loginPlain = decryptSecret(row.loginEnc);
  } catch {
    loginPlain = null;
  }
  const passwordPlain = opts?.includeSecrets ? decryptSecret(row.passwordEnc) : null;
  const apiKeyPlain = opts?.includeSecrets ? decryptSecret(row.apiKeyEnc) : null;

  const apiKeyMasked = row.apiKeyHint
    ? `••••${row.apiKeyHint}`
    : row.apiKeyEnc
      ? '••••'
      : null;

  const alias = (row.alias || '').trim();
  const displayName = alias || loginPlain || '—';
  const gravatar = gravatarUrl(loginPlain, row.code, 128, 'account');
  const hasCustomAvatar = Boolean(row.avatarIcon || row.avatarOriginal);
  const v = row.updatedAt ? `?v=${row.updatedAt.getTime()}` : '';
  const customOriginal = hasCustomAvatar && row.avatarOriginal
    ? `/api/media/account-avatars/${row.code}/original${v}`
    : null;
  const customIcon = hasCustomAvatar && row.avatarIcon
    ? `/api/media/account-avatars/${row.code}/icon${v}`
    : null;
  const provV = row.provider?.updatedAt
    ? `?v=${row.provider.updatedAt.getTime()}`
    : '';
  const providerIconUrl = row.provider?.icon
    ? `/api/media/provider-icons/${row.provider.code}${provV}`
    : row.provider
      ? defaultProviderIconUrl(row.provider.name)
      : null;
  const sub = row.subscriptionType;

  const base: AccountPublic = {
    id: row.code,
    alias,
    displayName,
    category: row.category?.name ?? '',
    categoryId: row.category?.code ?? null,
    categoryColor: row.category?.color ?? null,
    categoryColorDerived: row.category ? row.category.colorDerived !== false : true,
    provider: row.provider?.name ?? '',
    providerId: row.provider?.code ?? null,
    providerColor: row.provider?.color ?? null,
    providerColorDerived: row.provider ? row.provider.colorDerived !== false : true,
    providerIconUrl,
    subscriptionTypeId: sub?.code ?? null,
    subscriptionType: sub?.name ?? null,
    subscriptionLabel: sub ? formatSubscriptionLabel(sub) : null,
    subscriptionFee: sub?.fee ?? null,
    subscriptionCurrency: sub?.currency ?? null,
    subscriptionPeriod: sub?.billingPeriod ?? null,
    login: loginPlain,
    loginMasked: loginPlain,
    apiKeyMasked,
    hasPassword: Boolean(row.passwordEnc),
    hasApiKey: Boolean(row.apiKeyEnc),
    billDay: row.billDay,
    billTime: normalizeBillTime(row.billTime),
    timezone,
    timezoneOverride: override,
    startYearMonth: progress.startYearMonth,
    currentPeriod: progress.currentPeriod,
    totalPeriods: progress.totalPeriods,
    expiresDate: progress.expiresDate,
    expiresAt: progress.expiresAt,
    autoRenew,
    quotaTotal: row.quotaTotal,
    quotaUsed: used,
    quotas,
    quotaConsumed,
    quotaDefs,
    yearMonth,
    notes: row.notes,
    ...(() => {
      const resolved = resolveDivTasks(row.divTasks, row.provider?.divTasks);
      return {
        divTasks: resolved.tasks,
        divTasksInherited: resolved.inherited,
        providerDivTasks: parseDivTasks(row.provider?.divTasks),
      };
    })(),
    archived: row.archived,
    gravatarUrl: gravatar,
    avatarUrl: customOriginal || gravatar,
    avatarIconUrl: customIcon || gravatar,
    hasCustomAvatar,
    cycle,
    countdown: formatCountdown(cycle.hoursUntilReset),
  };

  if (opts?.includeSecrets) {
    base.secrets = {
      login: loginPlain,
      password: passwordPlain,
      apiKey: apiKeyPlain,
    };
  }
  return base;
}

/** Normalize to HH:mm (24h). Default midnight. */
export function normalizeBillTime(raw?: string | null): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec((raw || '0:00').trim());
  if (!m) return '00:00';
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function encOptional(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  return encryptSecret(value);
}

async function userTimezone(userId: number): Promise<string> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  return normalizeTimezone(u?.timezone || 'UTC');
}

export async function listAccounts(
  userId: number,
  opts?: { includeArchived?: boolean; includeSecrets?: boolean },
) {
  await ensureDefaultDicts(userId);
  const { keys } = await ensureCurrentMonthRows(userId);
  const defaultTz = await userTimezone(userId);
  const rows = await prisma.vaultAccount.findMany({
    where: {
      userId,
      ...(opts?.includeArchived ? {} : { archived: false }),
    },
    include: { category: true, provider: true, subscriptionType: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  });
  const usage = await usageForAccounts(
    userId,
    rows.map((r) => ({
      id: r.id,
      yearMonth:
        keys.get(r.id) ??
        billPeriodYearMonth(
          r.billDay,
          r.billTime,
          new Date(),
          normalizeTimezone(r.timezone || defaultTz),
        ),
    })),
  );
  const mapped = rows.map((r) => {
    const u = usage.get(r.id);
    const ym =
      u?.yearMonth ??
      keys.get(r.id) ??
      billPeriodYearMonth(
        r.billDay,
        r.billTime,
        new Date(),
        normalizeTimezone(r.timezone || defaultTz),
      );
    return toPublic(r, u?.used ?? 0, ym, {
      includeSecrets: opts?.includeSecrets,
      userTimezone: defaultTz,
      quotaConsumed: u?.quotas,
    });
  });
  mapped.sort(compareByUrgency);
  return mapped;
}

function periodKeyForRow(
  row: { billDay: number; billTime: string; timezone: string | null },
  userTimezone: string,
  now: Date = new Date(),
): string {
  return billPeriodYearMonth(
    row.billDay,
    row.billTime,
    now,
    normalizeTimezone(row.timezone || userTimezone),
  );
}

export async function getAccount(userId: number, code: string, includeSecrets = false) {
  const defaultTz = await userTimezone(userId);
  const row = await prisma.vaultAccount.findFirst({
    where: { code, userId },
    include: { category: true, provider: true, subscriptionType: true },
  });
  if (!row) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const yearMonth = periodKeyForRow(row, defaultTz);
  const usage = await usageForAccounts(userId, [{ id: row.id, yearMonth }]);
  const u = usage.get(row.id);
  return toPublic(row, u?.used ?? 0, u?.yearMonth ?? yearMonth, {
    includeSecrets,
    userTimezone: defaultTz,
    quotaConsumed: u?.quotas,
  });
}

export async function revealSecret(
  userId: number,
  code: string,
  field: 'login' | 'password' | 'apiKey',
): Promise<string | null> {
  const row = await prisma.vaultAccount.findFirst({ where: { code, userId } });
  if (!row) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const enc =
    field === 'login' ? row.loginEnc : field === 'password' ? row.passwordEnc : row.apiKeyEnc;
  return decryptSecret(enc);
}

type UpsertInput = {
  alias?: string | null;
  categoryId?: string | null;
  category?: string | null;
  providerId?: string | null;
  provider?: string | null;
  login?: string | null;
  password?: string | null;
  apiKey?: string | null;
  billDay?: number;
  billTime?: string;
  timezone?: string | null;
  /** YYYY-MM — preferred source of truth */
  startYearMonth?: string | null;
  /** When set without startYearMonth, derives start from current period + plan */
  currentPeriod?: number | null;
  autoRenew?: boolean | null;
  quotaTotal?: number;
  quotas?: Partial<Record<QuotaKey, number | null>>;
  notes?: string | null;
  divTasks?: DivTask[] | null;
  archived?: boolean;
  subscriptionTypeId?: string | null;
};

function quotaDataFromInput(input: UpsertInput): Partial<Record<QuotaKey, number | null>> {
  return parseQuotaInput(input.quotas ?? input);
}

async function billingPeriodForInput(
  userId: number,
  subscriptionTypeId: string | null | undefined,
  fallback?: string | null,
): Promise<string> {
  if (subscriptionTypeId) {
    const sub = await prisma.subscriptionType.findFirst({
      where: { userId, code: subscriptionTypeId },
    });
    if (sub) return sub.billingPeriod;
  }
  return fallback || 'month';
}

/** Resolve stored startYearMonth from startYearMonth and/or currentPeriod. */
async function resolveStartYearMonthValue(
  userId: number,
  input: Pick<UpsertInput, 'startYearMonth' | 'currentPeriod' | 'subscriptionTypeId'>,
  fallbackBillingPeriod?: string | null,
): Promise<string | null> {
  if (input.startYearMonth !== undefined) {
    const explicit = normalizeYearMonth(input.startYearMonth);
    if (explicit) return explicit;
    // Explicit empty → allow deriving from currentPeriod if provided
    if (input.currentPeriod == null) return null;
  }
  if (input.currentPeriod != null) {
    const billingPeriod = await billingPeriodForInput(
      userId,
      input.subscriptionTypeId,
      fallbackBillingPeriod,
    );
    return startYearMonthFromPeriod(
      Number(input.currentPeriod),
      billingPeriod,
      currentYearMonth(),
    );
  }
  return normalizeYearMonth(input.startYearMonth);
}

export async function createAccount(userId: number, input: UpsertInput) {
  await ensureDefaultDicts(userId);
  const alias = (input.alias ?? '').trim();
  const categoryId =
    (input.categoryId
      ? (await prisma.category.findFirst({ where: { userId, code: input.categoryId } }))?.id
      : null) ?? (await resolveCategoryId(userId, input.category));
  const providerId =
    (input.providerId
      ? (await prisma.provider.findFirst({ where: { userId, code: input.providerId } }))?.id
      : null) ?? (await resolveProviderId(userId, input.provider, categoryId));

  // If provider belongs to another category, align category to provider's.
  let finalCategoryId = categoryId;
  if (providerId) {
    const prov = await prisma.provider.findUnique({ where: { id: providerId } });
    if (prov) finalCategoryId = prov.categoryId;
  }

  let subscriptionTypeId: number | null = null;
  if (input.subscriptionTypeId) {
    const sub = await prisma.subscriptionType.findFirst({
      where: { userId, code: input.subscriptionTypeId },
    });
    subscriptionTypeId = sub?.id ?? null;
  }

  const startYearMonth = await resolveStartYearMonthValue(userId, input);
  const quotaPatch = quotaDataFromInput(input);
  const tzRaw = input.timezone != null ? String(input.timezone).trim() : '';
  const timezone = tzRaw ? normalizeTimezone(tzRaw) : null;

  const row = await prisma.vaultAccount.create({
    data: {
      userId,
      alias,
      categoryId: finalCategoryId,
      providerId,
      subscriptionTypeId,
      loginEnc: encOptional(input.login) ?? null,
      passwordEnc: encOptional(input.password) ?? null,
      apiKeyEnc: encOptional(input.apiKey) ?? null,
      loginHint: hintFromSecret(input.login ?? null),
      apiKeyHint: hintFromSecret(input.apiKey ?? null),
      billDay: Math.min(31, Math.max(1, input.billDay ?? 1)),
      billTime: normalizeBillTime(input.billTime),
      timezone,
      startYearMonth,
      autoRenew: input.autoRenew !== false,
      quotaTotal: Math.max(0, input.quotaTotal ?? 100),
      ...quotaPatch,
      notes: input.notes?.trim() || null,
      divTasks:
        input.divTasks === null
          ? null
          : input.divTasks !== undefined
            ? serializeDivTasks(input.divTasks, { explicitEmpty: true })
            : null,
    },
    include: { category: true, provider: true, subscriptionType: true },
  });
  const defaultTz = await userTimezone(userId);
  const yearMonth = periodKeyForRow(row, defaultTz);
  await ensureCurrentMonthRows(userId);
  return toPublic(row, 0, yearMonth, { userTimezone: defaultTz });
}

export async function updateAccount(userId: number, code: string, input: Partial<UpsertInput>) {
  const existing = await prisma.vaultAccount.findFirst({ where: { code, userId } });
  if (!existing) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const data: Record<string, unknown> = {};
  if (input.alias !== undefined) data.alias = (input.alias ?? '').trim();
  if (input.billDay != null) data.billDay = Math.min(31, Math.max(1, input.billDay));
  if (input.billTime != null) data.billTime = normalizeBillTime(input.billTime);
  if (input.timezone !== undefined) {
    const tzRaw = input.timezone != null ? String(input.timezone).trim() : '';
    data.timezone = tzRaw ? normalizeTimezone(tzRaw) : null;
  }
  if (input.divTasks !== undefined) {
    data.divTasks =
      input.divTasks === null
        ? null
        : serializeDivTasks(input.divTasks, { explicitEmpty: true });
  }
  const quotaPatch = quotaDataFromInput(input);
  for (const n of QUOTA_SLOTS) {
    const k = quotaKey(n);
    if (k in quotaPatch) data[k] = quotaPatch[k];
  }
  if (input.quotas) {
    const fromMap = parseQuotaInput(input.quotas);
    for (const n of QUOTA_SLOTS) {
      const k = quotaKey(n);
      if (k in fromMap) data[k] = fromMap[k];
    }
  }
  if (input.startYearMonth !== undefined || input.currentPeriod != null) {
    let fallbackPeriod: string | null = null;
    if (existing.subscriptionTypeId) {
      const sub = await prisma.subscriptionType.findUnique({
        where: { id: existing.subscriptionTypeId },
      });
      fallbackPeriod = sub?.billingPeriod ?? null;
    }
    const subCode =
      input.subscriptionTypeId !== undefined
        ? input.subscriptionTypeId
        : (
            existing.subscriptionTypeId
              ? (
                  await prisma.subscriptionType.findUnique({
                    where: { id: existing.subscriptionTypeId },
                  })
                )?.code
              : null
          );
    data.startYearMonth = await resolveStartYearMonthValue(
      userId,
      {
        startYearMonth: input.startYearMonth,
        currentPeriod: input.currentPeriod,
        subscriptionTypeId: subCode,
      },
      fallbackPeriod,
    );
  }
  if (input.autoRenew != null) data.autoRenew = Boolean(input.autoRenew);
  if (input.quotaTotal != null) data.quotaTotal = Math.max(0, input.quotaTotal);
  if (input.notes !== undefined) data.notes = input.notes?.trim() || null;
  if (input.archived != null) data.archived = input.archived;

  let nextCategoryId: number | null | undefined;
  if (input.categoryId !== undefined || input.category !== undefined) {
    nextCategoryId =
      (input.categoryId
        ? (await prisma.category.findFirst({ where: { userId, code: input.categoryId } }))?.id
        : null) ?? (await resolveCategoryId(userId, input.category));
    data.categoryId = nextCategoryId;
  }
  if (input.providerId !== undefined || input.provider !== undefined) {
    const providerId =
      (input.providerId
        ? (await prisma.provider.findFirst({ where: { userId, code: input.providerId } }))?.id
        : null) ??
      (await resolveProviderId(
        userId,
        input.provider,
        nextCategoryId ?? existing.categoryId,
      ));
    data.providerId = providerId;
    if (providerId) {
      const prov = await prisma.provider.findUnique({ where: { id: providerId } });
      if (prov) data.categoryId = prov.categoryId;
    }
  }

  if (input.login !== undefined) {
    data.loginEnc = encOptional(input.login) ?? null;
    data.loginHint = hintFromSecret(input.login);
  }
  if (input.password !== undefined) {
    data.passwordEnc = encOptional(input.password) ?? null;
  }
  if (input.apiKey !== undefined) {
    data.apiKeyEnc = encOptional(input.apiKey) ?? null;
    data.apiKeyHint = hintFromSecret(input.apiKey);
  }
  if (input.subscriptionTypeId !== undefined) {
    if (!input.subscriptionTypeId) {
      data.subscriptionTypeId = null;
    } else {
      const sub = await prisma.subscriptionType.findFirst({
        where: { userId, code: input.subscriptionTypeId },
      });
      data.subscriptionTypeId = sub?.id ?? null;
    }
  }

  const row = await prisma.vaultAccount.update({
    where: { id: existing.id },
    data,
    include: { category: true, provider: true, subscriptionType: true },
  });
  const defaultTz = await userTimezone(userId);
  const yearMonth = periodKeyForRow(row, defaultTz);
  const usage = await usageForAccounts(userId, [{ id: row.id, yearMonth }]);
  const u = usage.get(row.id);
  return toPublic(row, u?.used ?? 0, u?.yearMonth ?? yearMonth, {
    userTimezone: defaultTz,
    quotaConsumed: u?.quotas,
  });
}

export async function deleteAccount(userId: number, code: string) {
  const existing = await prisma.vaultAccount.findFirst({ where: { code, userId } });
  if (!existing) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  try {
    const { clearAccountAvatar } = await import('./avatarService.js');
    await clearAccountAvatar(userId, code);
  } catch {
    /* ignore missing avatar */
  }
  await prisma.vaultAccount.delete({ where: { id: existing.id } });
}

/** Adjust current-month usage (board quick buttons + API). */
export async function adjustUsage(
  userId: number,
  code: string,
  mode: 'add' | 'set',
  amount: number,
) {
  await adjustMonthlyUsage(userId, code, { mode, amount });
  return getAccount(userId, code);
}

/** Record quota1..10 consumption and mark primary progress 100%. */
export async function checkinUsage(
  userId: number,
  code: string,
  input: {
    yearMonth?: string;
    quotas?: Partial<Record<QuotaKey, number | null>>;
    note?: string | null;
  },
) {
  await checkinMonthlyUsage(userId, code, input);
  return getAccount(userId, code);
}

export async function recommendRoute(userId: number, includeSecret = false) {
  const accounts = await listAccounts(userId, { includeSecrets: includeSecret });
  const eligible = accounts.filter((a) => a.cycle.remaining > 0);
  if (eligible.length === 0) return null;
  return eligible[0]!;
}
