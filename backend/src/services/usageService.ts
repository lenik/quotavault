import { prisma } from '../lib/prisma.js';
import { decryptSecret } from '../lib/crypto.js';
import { gravatarUrl } from '../lib/gravatar.js';
import { defaultProviderIconUrl } from '../lib/providerIcons.js';
import {
  computeUsageStats,
  currentYearMonth,
  type UsageStatRow,
} from '../lib/usageStats.js';
import {
  parseQuotaInput,
  readQuotaUsed,
  type QuotaKey,
} from '../lib/quotas.js';

function accountDisplayName(account: {
  alias: string;
  loginEnc: string | null;
}): string {
  const alias = (account.alias || '').trim();
  if (alias) return alias;
  try {
    return decryptSecret(account.loginEnc) || '—';
  } catch {
    return '—';
  }
}

async function getAccountOrThrow(userId: number, code: string) {
  const row = await prisma.vaultAccount.findFirst({
    where: { code, userId },
    include: { category: true, provider: true },
  });
  if (!row) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  return row;
}

export async function getOrCreateUsageMonth(
  userId: number,
  accountId: number,
  yearMonth: string,
  quotaTotal: number,
) {
  return prisma.usageMonth.upsert({
    where: { accountId_yearMonth: { accountId, yearMonth } },
    create: {
      userId,
      accountId,
      yearMonth,
      used: 0,
      quotaTotal,
    },
    update: {},
  });
}

export async function listUsageMonths(
  userId: number,
  opts?: { yearMonth?: string; accountId?: string },
) {
  // Auto-create current-month bill rows for all active accounts.
  const ym = currentYearMonth();
  if (!opts?.yearMonth || opts.yearMonth === ym) {
    await ensureCurrentMonthRows(userId);
  }

  const accountFilter = opts?.accountId
    ? await prisma.vaultAccount.findFirst({
        where: { code: opts.accountId, userId },
      })
    : null;
  if (opts?.accountId && !accountFilter) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const rows = await prisma.usageMonth.findMany({
    where: {
      userId,
      ...(opts?.yearMonth ? { yearMonth: opts.yearMonth } : {}),
      ...(accountFilter ? { accountId: accountFilter.id } : {}),
    },
    include: {
      account: { include: { category: true, provider: true } },
    },
    orderBy: [{ yearMonth: 'desc' }, { id: 'asc' }],
  });

  return rows.map((r) => {
    let login: string | null = null;
    try {
      login = decryptSecret(r.account.loginEnc);
    } catch {
      login = null;
    }
    const alias = (r.account.alias || '').trim();
    const acc = r.account;
    const hasCustomAvatar = Boolean(acc.avatarIcon || acc.avatarOriginal);
    const v = acc.updatedAt ? `?v=${acc.updatedAt.getTime()}` : '';
    const gravatar = gravatarUrl(login, acc.code, 128, 'account');
    const customIcon =
      hasCustomAvatar && acc.avatarIcon
        ? `/api/media/account-avatars/${acc.code}/icon${v}`
        : null;
    const provV = acc.provider?.updatedAt
      ? `?v=${acc.provider.updatedAt.getTime()}`
      : '';
    const providerIconUrl = acc.provider?.icon
      ? `/api/media/provider-icons/${acc.provider.code}${provV}`
      : acc.provider
        ? defaultProviderIconUrl(acc.provider.name)
        : null;
    const quotas = readQuotaUsed(r);
    const capacity = {
      quota1: acc.quota1,
      quota2: acc.quota2,
      quota3: acc.quota3,
      quota4: acc.quota4,
      quota5: acc.quota5,
      quota6: acc.quota6,
      quota7: acc.quota7,
      quota8: acc.quota8,
      quota9: acc.quota9,
      quota10: acc.quota10,
    };
    return {
      id: r.code,
      yearMonth: r.yearMonth,
      used: r.used,
      quotaTotal: r.quotaTotal,
      remaining: Math.max(0, r.quotaTotal - r.used),
      usedPct: r.quotaTotal > 0 ? Math.round((r.used / r.quotaTotal) * 1000) / 10 : 0,
      quotas,
      capacity,
      quotaDefs: acc.provider?.quotaDefs
        ? (() => {
            try {
              return JSON.parse(acc.provider.quotaDefs);
            } catch {
              return null;
            }
          })()
        : null,
      note: r.note,
      account: {
        id: acc.code,
        alias: alias || accountDisplayName(acc),
        login,
        category: acc.category?.name ?? '',
        categoryColor: acc.category?.color ?? null,
        categoryColorDerived: acc.category ? acc.category.colorDerived !== false : true,
        provider: acc.provider?.name ?? '',
        providerColor: acc.provider?.color ?? null,
        providerColorDerived: acc.provider ? acc.provider.colorDerived !== false : true,
        providerIconUrl,
        avatarUrl: customIcon || gravatar,
        avatarIconUrl: customIcon || gravatar,
        gravatarUrl: gravatar,
      },
    };
  });
}

export async function adjustMonthlyUsage(
  userId: number,
  accountCode: string,
  input: {
    yearMonth?: string;
    mode: 'add' | 'set';
    amount: number;
    note?: string | null;
  },
) {
  const account = await getAccountOrThrow(userId, accountCode);
  const yearMonth = input.yearMonth || currentYearMonth();
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    yearMonth,
    account.quotaTotal,
  );

  const next =
    input.mode === 'add'
      ? Math.max(0, month.used + input.amount)
      : Math.max(0, input.amount);

  const updated = await prisma.usageMonth.update({
    where: { id: month.id },
    data: {
      used: next,
      // keep quota in sync with account default if still at create default
      quotaTotal: month.quotaTotal || account.quotaTotal,
      ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
    },
  });

  await prisma.usageEvent.create({
    data: {
      userId,
      accountId: account.id,
      yearMonth,
      mode: input.mode,
      amount: input.amount,
      usedAfter: next,
      note: input.note?.trim() || null,
    },
  });

  return {
    id: updated.code,
    yearMonth: updated.yearMonth,
    used: updated.used,
    quotaTotal: updated.quotaTotal,
    remaining: Math.max(0, updated.quotaTotal - updated.used),
    usedPct:
      updated.quotaTotal > 0
        ? Math.round((updated.used / updated.quotaTotal) * 1000) / 10
        : 0,
    accountId: account.code,
    alias: account.alias,
  };
}

export async function setMonthQuota(
  userId: number,
  accountCode: string,
  yearMonth: string,
  quotaTotal: number,
) {
  const account = await getAccountOrThrow(userId, accountCode);
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    yearMonth,
    account.quotaTotal,
  );
  const updated = await prisma.usageMonth.update({
    where: { id: month.id },
    data: { quotaTotal: Math.max(0, quotaTotal) },
  });
  return {
    id: updated.code,
    yearMonth: updated.yearMonth,
    used: updated.used,
    quotaTotal: updated.quotaTotal,
  };
}

export async function getUsageStats(userId: number, yearMonth?: string) {
  const rows = await prisma.usageMonth.findMany({
    where: { userId },
    include: { account: { include: { category: true, provider: true } } },
  });
  const mapped: UsageStatRow[] = rows.map((r) => ({
    accountId: r.account.code,
    alias: accountDisplayName(r.account),
    category: r.account.category?.name ?? '',
    provider: r.account.provider?.name ?? '',
    yearMonth: r.yearMonth,
    used: r.used,
    quotaTotal: r.quotaTotal,
  }));
  return computeUsageStats(mapped, yearMonth ?? currentYearMonth());
}

/** Ensure current month rows exist for all active accounts (for board + usage UI). */
export async function ensureCurrentMonthRows(userId: number) {
  const ym = currentYearMonth();
  const accounts = await prisma.vaultAccount.findMany({
    where: { userId, archived: false },
  });
  for (const a of accounts) {
    await getOrCreateUsageMonth(userId, a.id, ym, a.quotaTotal);
  }
  return ym;
}

export async function usageForAccounts(
  userId: number,
  accountIds: number[],
  yearMonth: string,
) {
  if (accountIds.length === 0) {
    return new Map<
      number,
      { used: number; quotaTotal: number; quotas: Record<QuotaKey, number> }
    >();
  }
  const rows = await prisma.usageMonth.findMany({
    where: { userId, yearMonth, accountId: { in: accountIds } },
  });
  return new Map(
    rows.map((r) => [
      r.accountId,
      { used: r.used, quotaTotal: r.quotaTotal, quotas: readQuotaUsed(r) },
    ]),
  );
}

/** Set quota1..10 consumed values and mark primary used = quotaTotal (100%). */
export async function checkinMonthlyUsage(
  userId: number,
  accountCode: string,
  input: {
    yearMonth?: string;
    quotas?: Partial<Record<QuotaKey, number | null>>;
    note?: string | null;
  },
) {
  const account = await getAccountOrThrow(userId, accountCode);
  const yearMonth = input.yearMonth || currentYearMonth();
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    yearMonth,
    account.quotaTotal,
  );
  const parsed = parseQuotaInput(input.quotas ?? {});
  const nextUsed = Math.max(0, account.quotaTotal);
  const data: Record<string, unknown> = {
    used: nextUsed,
    quotaTotal: account.quotaTotal,
    ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
  };
  for (const [k, v] of Object.entries(parsed)) {
    data[k] = v == null ? 0 : Math.max(0, Number(v));
  }
  const updated = await prisma.usageMonth.update({
    where: { id: month.id },
    data,
  });
  await prisma.usageEvent.create({
    data: {
      userId,
      accountId: account.id,
      yearMonth,
      mode: 'checkin',
      amount: nextUsed,
      usedAfter: nextUsed,
      note: input.note?.trim() || JSON.stringify(parsed),
    },
  });
  return {
    id: updated.code,
    yearMonth: updated.yearMonth,
    used: updated.used,
    quotaTotal: updated.quotaTotal,
    quotas: readQuotaUsed(updated),
    accountId: account.code,
  };
}
