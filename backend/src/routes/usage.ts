import type { FastifyInstance } from 'fastify';
import {
  adjustMonthlyUsage,
  getUsageStats,
  listUsageMonths,
  setMonthQuota,
} from '../services/usageService.js';

export async function usageRoutes(app: FastifyInstance) {
  app.get('/api/usage', async (req) => {
    const q = req.query as { yearMonth?: string; accountId?: string };
    return {
      items: await listUsageMonths(req.authUser!.id, {
        yearMonth: q.yearMonth,
        accountId: q.accountId,
      }),
    };
  });

  app.get('/api/usage/stats', async (req) => {
    const q = req.query as { yearMonth?: string };
    return { stats: await getUsageStats(req.authUser!.id, q.yearMonth) };
  });

  app.post('/api/usage', async (req, reply) => {
    const body = (req.body ?? {}) as {
      account_id?: string;
      accountId?: string;
      yearMonth?: string;
      mode?: 'add' | 'set';
      amount?: number;
      note?: string;
    };
    const accountId = body.account_id || body.accountId;
    if (!accountId) {
      return reply.status(400).send({ error: 'accountId is required' });
    }
    if (body.amount == null || Number.isNaN(Number(body.amount))) {
      return reply.status(400).send({ error: 'amount is required' });
    }
    try {
      const item = await adjustMonthlyUsage(req.authUser!.id, accountId, {
        yearMonth: body.yearMonth,
        mode: body.mode === 'set' ? 'set' : 'add',
        amount: Number(body.amount),
        note: body.note,
      });
      return { item };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.patch('/api/usage/quota', async (req, reply) => {
    const body = (req.body ?? {}) as {
      accountId?: string;
      yearMonth?: string;
      quotaTotal?: number;
    };
    if (!body.accountId || !body.yearMonth || body.quotaTotal == null) {
      return reply.status(400).send({ error: 'accountId, yearMonth, quotaTotal required' });
    }
    try {
      const item = await setMonthQuota(
        req.authUser!.id,
        body.accountId,
        body.yearMonth,
        Number(body.quotaTotal),
      );
      return { item };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });
}
