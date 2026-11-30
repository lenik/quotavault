import type { FastifyInstance } from 'fastify';
import {
  adjustUsage,
  checkinUsage,
  createAccount,
  deleteAccount,
  getAccount,
  listAccounts,
  revealSecret,
  updateAccount,
} from '../services/accountService.js';
import {
  clearAccountAvatar,
  saveAccountAvatar,
} from '../services/avatarService.js';

export async function accountRoutes(app: FastifyInstance) {
  app.get('/api/accounts', async (req) => {
    return { accounts: await listAccounts(req.authUser!.id) };
  });

  app.get<{ Params: { id: string } }>('/api/accounts/:id', async (req, reply) => {
    try {
      return { account: await getAccount(req.authUser!.id, req.params.id) };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post('/api/accounts', async (req, reply) => {
    try {
      const body = req.body as Parameters<typeof createAccount>[1];
      const account = await createAccount(req.authUser!.id, body);
      return reply.status(201).send({ account });
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.patch<{ Params: { id: string } }>('/api/accounts/:id', async (req, reply) => {
    try {
      const account = await updateAccount(
        req.authUser!.id,
        req.params.id,
        req.body as Parameters<typeof updateAccount>[2],
      );
      return { account };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.delete<{ Params: { id: string } }>('/api/accounts/:id', async (req, reply) => {
    try {
      await deleteAccount(req.authUser!.id, req.params.id);
      return { ok: true };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post<{ Params: { id: string } }>('/api/accounts/:id/usage', async (req, reply) => {
    const body = (req.body ?? {}) as { mode?: 'add' | 'set'; amount?: number };
    try {
      const account = await adjustUsage(
        req.authUser!.id,
        req.params.id,
        body.mode === 'set' ? 'set' : 'add',
        Number(body.amount ?? 0),
      );
      return { account };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post<{ Params: { id: string } }>('/api/accounts/:id/checkin', async (req, reply) => {
    const body = (req.body ?? {}) as {
      yearMonth?: string;
      quotas?: Record<string, number | null>;
      note?: string | null;
    };
    try {
      const account = await checkinUsage(req.authUser!.id, req.params.id, body);
      return { account };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post<{ Params: { id: string; field: string } }>(
    '/api/accounts/:id/reveal/:field',
    async (req, reply) => {
      const field = req.params.field;
      if (field !== 'login' && field !== 'password' && field !== 'apiKey') {
        return reply.status(400).send({ error: 'Invalid field' });
      }
      try {
        const value = await revealSecret(req.authUser!.id, req.params.id, field);
        return { value };
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.status(err.statusCode ?? 500).send({ error: err.message });
      }
    },
  );

  app.post<{ Params: { id: string } }>('/api/accounts/:id/avatar', async (req, reply) => {
    const body = (req.body ?? {}) as {
      original?: { mime?: string; data?: string };
      icon?: { mime?: string; data?: string };
    };
    if (!body.original?.data || !body.icon?.data) {
      return reply.status(400).send({ error: 'original and icon image data required' });
    }
    try {
      await saveAccountAvatar(req.authUser!.id, req.params.id, {
        original: { mime: body.original.mime || 'image/jpeg', data: body.original.data },
        icon: { mime: body.icon.mime || 'image/png', data: body.icon.data },
      });
      const account = await getAccount(req.authUser!.id, req.params.id);
      return { account };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.delete<{ Params: { id: string } }>('/api/accounts/:id/avatar', async (req, reply) => {
    try {
      await clearAccountAvatar(req.authUser!.id, req.params.id);
      const account = await getAccount(req.authUser!.id, req.params.id);
      return { account };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });
}
