import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import { parseDivTasks } from '../lib/divTasks.js';
import {
  createCategory,
  createProvider,
  createSubscriptionType,
  deleteCategory,
  deleteProvider,
  deleteSubscriptionType,
  listCategories,
  listProviders,
  listSubscriptionTypes,
  updateCategory,
  updateProvider,
  updateSubscriptionType,
} from '../services/dictService.js';
import {
  clearProviderIcon,
  resolveProviderIconFile,
  saveProviderIcon,
} from '../services/avatarService.js';

export async function dictRoutes(app: FastifyInstance) {
  app.get('/api/dicts/categories', async (req) => {
    const q = req.query as { all?: string };
    return {
      categories: await listCategories(req.authUser!.id, q.all === '1'),
    };
  });

  app.post('/api/dicts/categories', async (req, reply) => {
    const body = (req.body ?? {}) as {
      name?: string;
      color?: string;
      colorDerived?: boolean;
    };
    try {
      const category = await createCategory(req.authUser!.id, {
        name: body.name ?? '',
        color: body.color,
        colorDerived: body.colorDerived,
      });
      return reply.status(201).send({ category });
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.patch<{ Params: { id: string } }>('/api/dicts/categories/:id', async (req, reply) => {
    try {
      const category = await updateCategory(
        req.authUser!.id,
        req.params.id,
        req.body as {
          name?: string;
          color?: string;
          colorDerived?: boolean;
          sortOrder?: number;
          archived?: boolean;
        },
      );
      return { category };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.delete<{ Params: { id: string } }>('/api/dicts/categories/:id', async (req, reply) => {
    try {
      return await deleteCategory(req.authUser!.id, req.params.id);
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.get('/api/dicts/providers', async (req) => {
    const q = req.query as { all?: string; categoryId?: string };
    return {
      providers: await listProviders(req.authUser!.id, {
        includeArchived: q.all === '1',
        categoryId: q.categoryId,
      }),
    };
  });

  app.post('/api/dicts/providers', async (req, reply) => {
    const body = (req.body ?? {}) as { name?: string; categoryId?: string; color?: string };
    try {
      const provider = await createProvider(req.authUser!.id, {
        name: body.name ?? '',
        categoryId: body.categoryId ?? '',
        color: body.color,
      });
      return reply.status(201).send({ provider });
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.patch<{ Params: { id: string } }>('/api/dicts/providers/:id', async (req, reply) => {
    try {
      const body = (req.body ?? {}) as {
        name?: string;
        color?: string;
        colorDerived?: boolean;
        categoryId?: string;
        sortOrder?: number;
        archived?: boolean;
        quotaDefs?: Array<{ name: string; unit: string } | null> | null;
        divTasks?: unknown;
      };
      const provider = await updateProvider(req.authUser!.id, req.params.id, {
        ...body,
        divTasks:
          body.divTasks === undefined ? undefined : parseDivTasks(body.divTasks),
      });
      return { provider };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.delete<{ Params: { id: string } }>('/api/dicts/providers/:id', async (req, reply) => {
    try {
      return await deleteProvider(req.authUser!.id, req.params.id);
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post<{ Params: { id: string } }>(
    '/api/dicts/providers/:id/icon',
    async (req, reply) => {
      const body = (req.body ?? {}) as { mime?: string; data?: string };
      if (!body.data) {
        return reply.status(400).send({ error: 'icon data required' });
      }
      try {
        const row = await saveProviderIcon(req.authUser!.id, req.params.id, {
          mime: body.mime || 'image/png',
          data: body.data,
        });
        const providers = await listProviders(req.authUser!.id, { includeArchived: true });
        const provider = providers.find((p) => p.id === row.code);
        return { provider };
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.status(err.statusCode ?? 500).send({ error: err.message });
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/dicts/providers/:id/icon',
    async (req, reply) => {
      try {
        const row = await clearProviderIcon(req.authUser!.id, req.params.id);
        const providers = await listProviders(req.authUser!.id, { includeArchived: true });
        const provider = providers.find((p) => p.id === row.code);
        return { provider };
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.status(err.statusCode ?? 500).send({ error: err.message });
      }
    },
  );

  app.get<{ Params: { code: string } }>(
    '/api/media/provider-icons/:code',
    async (req, reply) => {
      const file = await resolveProviderIconFile(req.params.code);
      if (!file) return reply.status(404).send({ error: 'Not found' });
      reply.header('Cache-Control', 'public, max-age=86400');
      reply.type(file.contentType);
      return reply.send(fs.createReadStream(file.absPath));
    },
  );

  app.get('/api/dicts/subscriptions', async (req) => {
    const q = req.query as { all?: string; providerId?: string };
    return {
      subscriptions: await listSubscriptionTypes(req.authUser!.id, {
        includeArchived: q.all === '1',
        providerId: q.providerId,
      }),
    };
  });

  app.post('/api/dicts/subscriptions', async (req, reply) => {
    const body = (req.body ?? {}) as {
      name?: string;
      fee?: number;
      currency?: string;
      billingPeriod?: string;
      providerId?: string | null;
    };
    try {
      const subscription = await createSubscriptionType(req.authUser!.id, {
        name: body.name ?? '',
        fee: body.fee,
        currency: body.currency,
        billingPeriod: body.billingPeriod,
        providerId: body.providerId,
      });
      return reply.status(201).send({ subscription });
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.patch<{ Params: { id: string } }>(
    '/api/dicts/subscriptions/:id',
    async (req, reply) => {
      try {
        const subscription = await updateSubscriptionType(
          req.authUser!.id,
          req.params.id,
          req.body as {
            name?: string;
            fee?: number;
            currency?: string;
            billingPeriod?: string;
            providerId?: string | null;
            sortOrder?: number;
            archived?: boolean;
          },
        );
        return { subscription };
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.status(err.statusCode ?? 500).send({ error: err.message });
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/dicts/subscriptions/:id',
    async (req, reply) => {
      try {
        return await deleteSubscriptionType(req.authUser!.id, req.params.id);
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.status(err.statusCode ?? 500).send({ error: err.message });
      }
    },
  );
}
