import { prisma } from '../lib/prisma.js';
import { decryptSecret } from '../lib/crypto.js';
import { parseImportContent, pick, type RowObject } from '../lib/parseImport.js';
import { createAccount, updateAccount } from './accountService.js';
import { adjustMonthlyUsage, setMonthQuota } from './usageService.js';
import { currentYearMonth } from '../lib/usageStats.js';

export type ImportProgressEvent =
  | { type: 'start'; total: number }
  | { type: 'progress'; current: number; total: number; status: string }
  | {
      type: 'row';
      current: number;
      total: number;
      result: 'created' | 'updated' | 'skipped' | 'error';
      label: string;
      message?: string;
    }
  | {
      type: 'done';
      stats: ImportStats;
    };

export type ImportStats = {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  errorMessages: string[];
};

function emptyStats(total: number): ImportStats {
  return { total, created: 0, updated: 0, skipped: 0, errors: 0, errorMessages: [] };
}

async function findAccountMatch(
  userId: number,
  opts: { id?: string; alias?: string; login?: string },
) {
  if (opts.id) {
    const byCode = await prisma.vaultAccount.findFirst({
      where: { userId, code: opts.id },
    });
    if (byCode) return byCode;
  }
  if (opts.alias) {
    const byAlias = await prisma.vaultAccount.findFirst({
      where: { userId, alias: opts.alias },
    });
    if (byAlias) return byAlias;
  }
  if (opts.login) {
    const candidates = await prisma.vaultAccount.findMany({
      where: { userId, loginEnc: { not: null } },
      select: { id: true, code: true, alias: true, loginEnc: true },
    });
    for (const c of candidates) {
      try {
        if (decryptSecret(c.loginEnc) === opts.login) {
          return prisma.vaultAccount.findUniqueOrThrow({ where: { id: c.id } });
        }
      } catch {
        /* ignore decrypt errors */
      }
    }
  }
  return null;
}

export async function* importAccounts(
  userId: number,
  format: 'csv' | 'json',
  content: string,
): AsyncGenerator<ImportProgressEvent> {
  const rows = parseImportContent(format, content);
  const stats = emptyStats(rows.length);
  yield { type: 'start', total: rows.length };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const current = i + 1;
    const alias = pick(row, 'alias', 'name', 'displayname');
    const login = pick(row, 'login', 'email', 'username', 'account');
    const id = pick(row, 'id', 'code', 'accountid');
    const label = alias || login || id || `row ${current}`;

    yield {
      type: 'progress',
      current,
      total: rows.length,
      status: `Importing account ${label}…`,
    };

    try {
      const category = pick(row, 'category');
      const provider = pick(row, 'provider');
      const password = pick(row, 'password', 'pass', 'passwd');
      const apiKey = pick(row, 'apikey', 'api_key', 'key', 'token');
      const billDay = Number(pick(row, 'billday', 'bill_day', 'day') || '1');
      const billTime = pick(row, 'billtime', 'bill_time', 'time') || '0:00';
      const quotaRaw = pick(row, 'quotatotal', 'quota', 'quota_total', 'limit');
      const quotaTotal = quotaRaw ? Number(quotaRaw) : 100;
      const notes = pick(row, 'notes', 'note', 'remark') || null;

      if (!alias && !login && !id) {
        stats.skipped++;
        yield {
          type: 'row',
          current,
          total: rows.length,
          result: 'skipped',
          label,
          message: 'Missing alias/login/id',
        };
        continue;
      }

      const existing = await findAccountMatch(userId, { id, alias, login });
      if (existing) {
        await updateAccount(userId, existing.code, {
          alias: alias || existing.alias,
          category: category || undefined,
          provider: provider || undefined,
          ...(login ? { login } : {}),
          ...(password ? { password } : {}),
          ...(apiKey ? { apiKey } : {}),
          billDay: Number.isFinite(billDay) ? billDay : existing.billDay,
          billTime,
          quotaTotal: Number.isFinite(quotaTotal) ? quotaTotal : existing.quotaTotal,
          notes,
        });
        stats.updated++;
        yield {
          type: 'row',
          current,
          total: rows.length,
          result: 'updated',
          label,
        };
      } else {
        await createAccount(userId, {
          alias,
          category: category || undefined,
          provider: provider || undefined,
          login: login || null,
          password: password || null,
          apiKey: apiKey || null,
          billDay: Number.isFinite(billDay) ? billDay : 1,
          billTime,
          quotaTotal: Number.isFinite(quotaTotal) ? quotaTotal : 100,
          notes,
        });
        stats.created++;
        yield {
          type: 'row',
          current,
          total: rows.length,
          result: 'created',
          label,
        };
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      stats.errors++;
      stats.errorMessages.push(`${label}: ${msg}`);
      yield {
        type: 'row',
        current,
        total: rows.length,
        result: 'error',
        label,
        message: msg,
      };
    }
  }

  yield { type: 'done', stats };
}

export async function* importUsage(
  userId: number,
  format: 'csv' | 'json',
  content: string,
): AsyncGenerator<ImportProgressEvent> {
  const rows = parseImportContent(format, content);
  const stats = emptyStats(rows.length);
  yield { type: 'start', total: rows.length };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const current = i + 1;
    const alias = pick(row, 'alias', 'name', 'account', 'accountalias');
    const login = pick(row, 'login', 'email', 'username');
    const id = pick(row, 'id', 'code', 'accountid', 'account_id');
    const yearMonth =
      pick(row, 'yearmonth', 'year_month', 'month', 'ym') || currentYearMonth();
    const label = `${alias || login || id || `row ${current}`} @ ${yearMonth}`;

    yield {
      type: 'progress',
      current,
      total: rows.length,
      status: `Importing usage ${label}…`,
    };

    try {
      const usedRaw = pick(row, 'used', 'usage', 'amount', 'quotaused');
      if (!usedRaw) {
        stats.skipped++;
        yield {
          type: 'row',
          current,
          total: rows.length,
          result: 'skipped',
          label,
          message: 'Missing used amount',
        };
        continue;
      }
      const used = Number(usedRaw);
      if (!Number.isFinite(used)) {
        throw new Error(`Invalid used value: ${usedRaw}`);
      }
      const mode = (pick(row, 'mode') || 'set').toLowerCase() === 'add' ? 'add' : 'set';
      const quotaRaw = pick(row, 'quotatotal', 'quota', 'quota_total', 'limit');
      const note = pick(row, 'notes', 'note') || null;

      const account = await findAccountMatch(userId, { id, alias, login });
      if (!account) {
        throw new Error('Account not found (need alias, login, or id)');
      }

      const existingMonth = await prisma.usageMonth.findUnique({
        where: {
          accountId_yearMonth: { accountId: account.id, yearMonth },
        },
      });

      await adjustMonthlyUsage(userId, account.code, {
        yearMonth,
        mode,
        amount: used,
        note,
      });

      if (quotaRaw) {
        const quotaTotal = Number(quotaRaw);
        if (Number.isFinite(quotaTotal)) {
          await setMonthQuota(userId, account.code, yearMonth, quotaTotal);
        }
      }

      if (existingMonth) {
        stats.updated++;
        yield { type: 'row', current, total: rows.length, result: 'updated', label };
      } else {
        stats.created++;
        yield { type: 'row', current, total: rows.length, result: 'created', label };
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      stats.errors++;
      stats.errorMessages.push(`${label}: ${msg}`);
      yield {
        type: 'row',
        current,
        total: rows.length,
        result: 'error',
        label,
        message: msg,
      };
    }
  }

  yield { type: 'done', stats };
}

export function detectFormat(filename: string, contentType?: string): 'csv' | 'json' {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.json') || contentType?.includes('json')) return 'json';
  return 'csv';
}

export type { RowObject };
