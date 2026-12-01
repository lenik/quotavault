import type { FastifyInstance } from 'fastify';
import {
  adjustMonthlyUsage,
  clearUsageEvents,
  getUsageStats,
  listUsageEvents,
  listUsageMonths,
  restoreUsageEvent,
  setDivTaskDone,
  setMonthQuota,
  updateUsageDetail,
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

  app.get('/api/usage/events', async (req, reply) => {
    const q = req.query as { accountId?: string; yearMonth?: string; limit?: string };
    if (!q.accountId) {
      return reply.status(400).send({ error: 'accountId is required' });
    }
    try {
      return {
        events: await listUsageEvents(req.authUser!.id, {
          accountId: q.accountId,
          yearMonth: q.yearMonth,
          limit: q.limit ? Number(q.limit) : undefined,
        }),
      };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.delete('/api/usage/events', async (req, reply) => {
    const q = req.query as { accountId?: string; yearMonth?: string };
    if (!q.accountId) {
      return reply.status(400).send({ error: 'accountId is required' });
    }
    try {
      return await clearUsageEvents(req.authUser!.id, {
        accountId: q.accountId,
        yearMonth: q.yearMonth,
      });
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post('/api/usage/events/restore', async (req, reply) => {
    const body = (req.body ?? {}) as { accountId?: string; eventId?: string };
    if (!body.accountId || !body.eventId) {
      return reply.status(400).send({ error: 'accountId, eventId required' });
    }
    try {
      const item = await restoreUsageEvent(req.authUser!.id, {
        accountId: body.accountId,
        eventId: body.eventId,
      });
      return { item };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post('/api/usage', async (req, reply) => {
    const body = (req.body ?? {}) as {
      account_id?: string;
      accountId?: string;
      yearMonth?: string;
      mode?: 'add' | 'set';
      amount?: number;
      note?: string;
      undo?: boolean;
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
        undo: Boolean(body.undo),
      });
      return { item };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.patch('/api/usage/detail', async (req, reply) => {
    const body = (req.body ?? {}) as {
      accountId?: string;
      yearMonth?: string;
      used?: number;
      quotas?: Record<string, number | null>;
      note?: string | null;
    };
    if (!body.accountId) {
      return reply.status(400).send({ error: 'accountId is required' });
    }
    try {
      const item = await updateUsageDetail(req.authUser!.id, body.accountId, {
        yearMonth: body.yearMonth,
        used: body.used,
        quotas: body.quotas,
        note: body.note,
      });
      return { item };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post('/api/usage/div', async (req, reply) => {
    const body = (req.body ?? {}) as {
      accountId?: string;
      yearMonth?: string;
      taskId?: string;
      slot?: number;
      done?: boolean;
      undo?: boolean;
    };
    if (!body.accountId || !body.taskId || body.done == null) {
      return reply.status(400).send({ error: 'accountId, taskId, done required' });
    }
    try {
      const item = await setDivTaskDone(req.authUser!.id, body.accountId, {
        yearMonth: body.yearMonth,
        taskId: body.taskId,
        slot: body.slot == null ? 0 : Number(body.slot),
        done: Boolean(body.done),
        undo: Boolean(body.undo),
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
