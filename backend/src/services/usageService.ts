import { prisma } from '../lib/prisma.js';
import { decryptSecret } from '../lib/crypto.js';
import { gravatarUrl } from '../lib/gravatar.js';
import { defaultProviderIconUrl } from '../lib/providerIcons.js';
import {
  billInstant,
  billPeriodYearMonth,
  computeSubscriptionProgress,
  normalizeTimezone,
  normalizeYearMonth,
  uiMonthToPeriodOffset,
} from '../lib/billCycle.js';
import {
  computeDivSlots,
  divDoneSlots,
  parseDivDone,
  resolveDivTasks,
  serializeDivDone,
  setDivDoneSlot,
  type DivSlotsByCadence,
} from '../lib/divTasks.js';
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

type AccountBillBits = {
  id: number;
  billDay: number;
  billTime: string;
  timezone: string | null;
  quotaTotal: number;
};

function accountPeriodKey(
  account: Pick<AccountBillBits, 'billDay' | 'billTime' | 'timezone'>,
  uiYearMonth?: string | null,
  now: Date = new Date(),
  userTimezone?: string | null,
): string {
  const tz = normalizeTimezone(account.timezone || userTimezone || 'UTC');
  const offset = uiMonthToPeriodOffset(uiYearMonth, now, tz);
  return billPeriodYearMonth(account.billDay, account.billTime, now, tz, offset);
}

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
    include: { category: true, provider: true, subscriptionType: true },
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
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const userTz = user?.timezone || 'UTC';
  const now = new Date();

  // UI yearMonth is a relative offset; resolve each account's bill-period key.
  const accounts = await prisma.vaultAccount.findMany({
    where: {
      userId,
      archived: false,
      ...(opts?.accountId ? { code: opts.accountId } : {}),
    },
    include: { category: true, provider: true, subscriptionType: true },
  });
  if (opts?.accountId && accounts.length === 0) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const resolved: { accountId: number; yearMonth: string }[] = [];
  for (const a of accounts) {
    const yearMonth = accountPeriodKey(a, opts?.yearMonth, now, userTz);
    await getOrCreateUsageMonth(userId, a.id, yearMonth, a.quotaTotal);
    resolved.push({ accountId: a.id, yearMonth });
  }

  if (resolved.length === 0) return [];

  const rows = await prisma.usageMonth.findMany({
    where: {
      userId,
      OR: resolved.map((r) => ({
        accountId: r.accountId,
        yearMonth: r.yearMonth,
      })),
    },
    include: {
      account: { include: { category: true, provider: true, subscriptionType: true } },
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
    const tz = normalizeTimezone(acc.timezone || userTz);
    const progress = computeSubscriptionProgress({
      startYearMonth: normalizeYearMonth(acc.startYearMonth),
      billingPeriod: acc.subscriptionType?.billingPeriod ?? 'month',
      autoRenew: acc.autoRenew !== false,
      billDay: acc.billDay,
      billTime: acc.billTime,
      timezone: tz,
    });
    const divSlots = divSlotsForPeriod(
      r.yearMonth,
      acc.billDay,
      acc.billTime,
      tz,
      now,
    );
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
      divTasks: resolveDivTasks(acc.divTasks, acc.provider?.divTasks).tasks,
      divDone: parseDivDone(r.divDone),
      divSlots,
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
        startYearMonth: progress.startYearMonth,
        currentPeriod: progress.currentPeriod,
        totalPeriods: progress.totalPeriods,
        expiresDate: progress.expiresDate,
        subscriptionLabel: acc.subscriptionType
          ? `${acc.subscriptionType.name}`
          : null,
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
    /** When true, restore prior used and delete the matching change-log row. */
    undo?: boolean;
  },
) {
  const account = await getAccountOrThrow(userId, accountCode);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const yearMonth = accountPeriodKey(
    account,
    input.yearMonth,
    new Date(),
    user?.timezone,
  );
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    yearMonth,
    account.quotaTotal,
  );

  const usedBefore = month.used;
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

  if (input.undo) {
    // Remove the log entry that moved usedBefore → current (usedAfter === usedBefore).
    const latest = await prisma.usageEvent.findFirst({
      where: {
        userId,
        accountId: account.id,
        yearMonth,
        usedAfter: usedBefore,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (latest) {
      await prisma.usageEvent.delete({ where: { id: latest.id } });
    }
  } else if (next !== usedBefore) {
    // Log only committed progress changes (skip no-op / drag noise).
    await prisma.usageEvent.create({
      data: {
        userId,
        accountId: account.id,
        yearMonth,
        mode: input.mode,
        amount: input.amount,
        usedBefore,
        usedAfter: next,
        note: input.note?.trim() || null,
      },
    });
  }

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
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const key = accountPeriodKey(account, yearMonth, new Date(), user?.timezone);
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    key,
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
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const userTz = user?.timezone || 'UTC';
  const now = new Date();
  const uiYm = yearMonth || currentYearMonth(now);
  const accounts = await prisma.vaultAccount.findMany({
    where: { userId, archived: false },
    include: { category: true, provider: true },
  });

  const focusRows: UsageStatRow[] = [];
  const allMapped: UsageStatRow[] = [];

  // Historical months keep their stored keys; focus month uses bill-period resolution.
  const stored = await prisma.usageMonth.findMany({
    where: { userId },
    include: { account: { include: { category: true, provider: true } } },
  });
  for (const r of stored) {
    allMapped.push({
      accountId: r.account.code,
      alias: accountDisplayName(r.account),
      category: r.account.category?.name ?? '',
      provider: r.account.provider?.name ?? '',
      yearMonth: r.yearMonth,
      used: r.used,
      quotaTotal: r.quotaTotal,
    });
  }

  for (const a of accounts) {
    const key = accountPeriodKey(a, uiYm, now, userTz);
    const month = await getOrCreateUsageMonth(userId, a.id, key, a.quotaTotal);
    focusRows.push({
      accountId: a.code,
      alias: accountDisplayName(a),
      category: a.category?.name ?? '',
      provider: a.provider?.name ?? '',
      // Tag with the UI month so stats focus + month list stay stable
      yearMonth: uiYm,
      used: month.used,
      quotaTotal: month.quotaTotal,
    });
  }

  // Merge: replace/add focus rows under the UI yearMonth label
  const withoutFocus = allMapped.filter((r) => r.yearMonth !== uiYm);
  return computeUsageStats([...withoutFocus, ...focusRows], uiYm);
}

/**
 * Ensure each active account has a UsageMonth for its current bill period
 * (keyed by period-start YYYY-MM, not calendar month).
 */
export async function ensureCurrentMonthRows(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const userTz = user?.timezone || 'UTC';
  const now = new Date();
  const accounts = await prisma.vaultAccount.findMany({
    where: { userId, archived: false },
  });
  const keys = new Map<number, string>();
  for (const a of accounts) {
    const ym = accountPeriodKey(a, null, now, userTz);
    await getOrCreateUsageMonth(userId, a.id, ym, a.quotaTotal);
    keys.set(a.id, ym);
  }
  return { calendarYm: currentYearMonth(now), keys };
}

export async function usageForAccounts(
  userId: number,
  accounts: { id: number; yearMonth: string }[],
) {
  if (accounts.length === 0) {
    return new Map<
      number,
      { used: number; quotaTotal: number; quotas: Record<QuotaKey, number>; yearMonth: string }
    >();
  }
  const rows = await prisma.usageMonth.findMany({
    where: {
      userId,
      OR: accounts.map((a) => ({ accountId: a.id, yearMonth: a.yearMonth })),
    },
  });
  return new Map(
    rows.map((r) => [
      r.accountId,
      {
        used: r.used,
        quotaTotal: r.quotaTotal,
        quotas: readQuotaUsed(r),
        yearMonth: r.yearMonth,
      },
    ]),
  );
}

/** Resolve the bill-period UsageMonth key for one account (UI month = relative offset). */
export async function resolveAccountPeriodKey(
  userId: number,
  accountCode: string,
  uiYearMonth?: string | null,
): Promise<string> {
  const account = await getAccountOrThrow(userId, accountCode);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  return accountPeriodKey(account, uiYearMonth, new Date(), user?.timezone);
}

/** Edit primary used + optional sub-quotas / note for a bill period (no force 100%). */
export async function updateUsageDetail(
  userId: number,
  accountCode: string,
  input: {
    yearMonth?: string;
    used?: number;
    quotas?: Partial<Record<QuotaKey, number | null>>;
    note?: string | null;
  },
) {
  const account = await getAccountOrThrow(userId, accountCode);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const yearMonth = accountPeriodKey(
    account,
    input.yearMonth,
    new Date(),
    user?.timezone,
  );
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    yearMonth,
    account.quotaTotal,
  );
  const usedBefore = month.used;
  const data: Record<string, unknown> = {
    quotaTotal: month.quotaTotal || account.quotaTotal,
  };
  if (input.used != null && Number.isFinite(Number(input.used))) {
    data.used = Math.max(0, Number(input.used));
  }
  if (input.note !== undefined) {
    data.note = input.note?.trim() || null;
  }
  const parsed = parseQuotaInput(input.quotas ?? {});
  for (const [k, v] of Object.entries(parsed)) {
    data[k] = v == null ? 0 : Math.max(0, Number(v));
  }
  const updated = await prisma.usageMonth.update({
    where: { id: month.id },
    data,
  });
  const usedAfter = Number(data.used ?? updated.used);
  const noteChanged =
    input.note !== undefined && (input.note?.trim() || null) !== (month.note || null);
  const quotasChanged = Object.keys(parsed).length > 0;
  if (usedAfter !== usedBefore || noteChanged || quotasChanged) {
    await prisma.usageEvent.create({
      data: {
        userId,
        accountId: account.id,
        yearMonth,
        mode: 'edit',
        amount: usedAfter,
        usedBefore,
        usedAfter,
        note:
          input.note?.trim() ||
          (quotasChanged ? JSON.stringify({ kind: 'edit', quotas: parsed }) : null),
      },
    });
  }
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
    quotas: readQuotaUsed(updated),
    note: updated.note,
    divDone: parseDivDone(updated.divDone),
    accountId: account.code,
  };
}

export async function listUsageEvents(
  userId: number,
  opts: { accountId: string; yearMonth?: string; limit?: number },
) {
  const account = await getAccountOrThrow(userId, opts.accountId);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const yearMonth = opts.yearMonth
    ? accountPeriodKey(account, opts.yearMonth, new Date(), user?.timezone)
    : undefined;
  const rows = await prisma.usageEvent.findMany({
    where: {
      userId,
      accountId: account.id,
      ...(yearMonth ? { yearMonth } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: Math.min(100, Math.max(1, opts.limit ?? 40)),
  });
  return rows.map((r) => ({
    id: r.code,
    yearMonth: r.yearMonth,
    mode: r.mode,
    amount: r.amount,
    usedBefore: r.usedBefore,
    usedAfter: r.usedAfter,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
  }));
}

/** Toggle a named div-task slot for the account's bill period. */
export async function setDivTaskDone(
  userId: number,
  accountCode: string,
  input: {
    yearMonth?: string;
    taskId: string;
    slot?: number;
    done: boolean;
    undo?: boolean;
  },
) {
  const account = await getAccountOrThrow(userId, accountCode);
  const tasks = resolveDivTasks(account.divTasks, account.provider?.divTasks).tasks;
  const task = tasks.find((t) => t.id === input.taskId);
  if (!task) {
    const err = new Error('Div task not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const yearMonth = accountPeriodKey(
    account,
    input.yearMonth,
    new Date(),
    user?.timezone,
  );
  const tz = normalizeTimezone(account.timezone || user?.timezone);
  const slots = divSlotsForPeriod(
    yearMonth,
    account.billDay,
    account.billTime,
    tz,
    new Date(),
  );
  const count = slots[task.cadence]?.count ?? 1;
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    yearMonth,
    account.quotaTotal,
  );
  const slot = input.slot ?? 0;
  const prevMap = parseDivDone(month.divDone);
  const prevSlots = divDoneSlots(prevMap, input.taskId, count);
  const prevDone = Boolean(prevSlots[slot]);
  const nextDone = Boolean(input.done);
  const map = setDivDoneSlot(prevMap, input.taskId, slot, nextDone, count);
  const updated = await prisma.usageMonth.update({
    where: { id: month.id },
    data: { divDone: serializeDivDone(map) },
  });
  if (input.undo) {
    const latest = await prisma.usageEvent.findFirst({
      where: {
        userId,
        accountId: account.id,
        yearMonth,
        mode: 'div',
      },
      orderBy: { createdAt: 'desc' },
    });
    if (latest?.note?.includes(`"taskId":"${task.id}"`) && latest.note.includes(`"slot":${slot}`)) {
      await prisma.usageEvent.delete({ where: { id: latest.id } });
    } else if (latest) {
      await prisma.usageEvent.delete({ where: { id: latest.id } });
    }
  } else if (prevDone !== nextDone) {
    await prisma.usageEvent.create({
      data: {
        userId,
        accountId: account.id,
        yearMonth,
        mode: 'div',
        amount: month.used,
        usedBefore: month.used,
        usedAfter: month.used,
        note: JSON.stringify({
          kind: 'div',
          taskId: task.id,
          taskName: task.name,
          slot,
          done: nextDone,
          prevDone,
          divDone: map,
        }),
      },
    });
  }
  return {
    id: updated.code,
    yearMonth: updated.yearMonth,
    divDone: parseDivDone(updated.divDone),
    divSlots: slots,
    accountId: account.code,
  };
}

export async function clearUsageEvents(
  userId: number,
  opts: { accountId: string; yearMonth?: string },
) {
  const account = await getAccountOrThrow(userId, opts.accountId);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const yearMonth = opts.yearMonth
    ? accountPeriodKey(account, opts.yearMonth, new Date(), user?.timezone)
    : undefined;
  const result = await prisma.usageEvent.deleteMany({
    where: {
      userId,
      accountId: account.id,
      ...(yearMonth ? { yearMonth } : {}),
    },
  });
  return { deleted: result.count };
}

/** Restore account period state to a logged checkpoint; drop newer log rows. */
export async function restoreUsageEvent(
  userId: number,
  opts: { accountId: string; eventId: string },
) {
  const account = await getAccountOrThrow(userId, opts.accountId);
  const event = await prisma.usageEvent.findFirst({
    where: { userId, accountId: account.id, code: opts.eventId },
  });
  if (!event) {
    const err = new Error('Event not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    event.yearMonth,
    account.quotaTotal,
  );
  const data: Record<string, unknown> = {
    used: event.usedAfter,
    quotaTotal: month.quotaTotal || account.quotaTotal,
  };
  let meta: Record<string, unknown> | null = null;
  if (event.note) {
    try {
      const parsed = JSON.parse(event.note);
      if (parsed && typeof parsed === 'object') meta = parsed as Record<string, unknown>;
    } catch {
      meta = null;
    }
  }
  if (meta?.divDone && typeof meta.divDone === 'object') {
    data.divDone = serializeDivDone(meta.divDone as Record<string, boolean[]>);
  } else if (event.mode === 'div' && meta) {
    const taskId = String(meta.taskId || '');
    const slot = Number(meta.slot ?? 0);
    const done = Boolean(meta.done);
    if (taskId) {
      const tasks = resolveDivTasks(account.divTasks, account.provider?.divTasks).tasks;
      const task = tasks.find((t) => t.id === taskId);
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true },
      });
      const tz = normalizeTimezone(account.timezone || user?.timezone);
      const slotInfo = divSlotsForPeriod(
        event.yearMonth,
        account.billDay,
        account.billTime,
        tz,
        new Date(),
      );
      const count = task ? slotInfo[task.cadence]?.count ?? 1 : 1;
      data.divDone = serializeDivDone(
        setDivDoneSlot(parseDivDone(month.divDone), taskId, slot, done, count),
      );
    }
  }
  const updated = await prisma.usageMonth.update({
    where: { id: month.id },
    data,
  });
  await prisma.usageEvent.deleteMany({
    where: {
      userId,
      accountId: account.id,
      yearMonth: event.yearMonth,
      createdAt: { gt: event.createdAt },
    },
  });
  return {
    id: updated.code,
    yearMonth: updated.yearMonth,
    used: updated.used,
    quotaTotal: updated.quotaTotal,
    divDone: parseDivDone(updated.divDone),
    accountId: account.code,
    eventId: event.code,
  };
}

function divSlotsForPeriod(
  yearMonth: string,
  billDay: number,
  billTime: string,
  timeZone: string,
  now: Date,
): DivSlotsByCadence {
  const ym = normalizeYearMonth(yearMonth);
  if (!ym) {
    return {
      daily: { count: 1, active: null },
      weekly: { count: 1, active: null },
      monthly: { count: 1, active: null },
    };
  }
  const [y, m] = ym.split('-').map(Number);
  const periodStart = billInstant(y, m, billDay, billTime, timeZone);
  const periodEnd = billInstant(y, m + 1, billDay, billTime, timeZone);
  return computeDivSlots(periodStart, periodEnd, now, timeZone);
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
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const yearMonth = accountPeriodKey(
    account,
    input.yearMonth,
    new Date(),
    user?.timezone,
  );
  const month = await getOrCreateUsageMonth(
    userId,
    account.id,
    yearMonth,
    account.quotaTotal,
  );
  const parsed = parseQuotaInput(input.quotas ?? {});
  const usedBefore = month.used;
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
      usedBefore,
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
