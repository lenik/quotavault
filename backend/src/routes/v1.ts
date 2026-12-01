import type { FastifyInstance, FastifyRequest } from 'fastify';
import { loadVersionInfo } from '../lib/changelog.js';
import {
  adjustUsage,
  listAccounts,
  recommendRoute,
} from '../services/accountService.js';

/** Public Router / script API — authenticated via USER_API_TOKEN */
export async function v1Routes(app: FastifyInstance) {
  /** Debian changelog version history — no auth required */
  const versionHandler = async (req: FastifyRequest) => {
    const q = (req.query ?? {}) as { lang?: string };
    return loadVersionInfo(q.lang, String(req.headers['accept-language'] ?? ''));
  };
  app.get('/api/version', versionHandler);
  app.get('/api/v1/version', versionHandler);

  app.get('/api/v1/accounts', async (req) => {
    const accounts = await listAccounts(req.authUser!.id);
    return {
      accounts: accounts.map((a) => ({
        id: a.id,
        alias: a.alias,
        category: a.category,
        provider: a.provider,
        quotaTotal: a.quotaTotal,
        quotaUsed: a.quotaUsed,
        remaining: a.cycle.remaining,
        remainingPct: a.cycle.remainingPct,
        usedPct: a.cycle.usedPct,
        nextResetAt: a.cycle.nextResetAt,
        hoursUntilReset: a.cycle.hoursUntilReset,
        daysUntilReset: a.cycle.daysUntilReset,
        urgencyScore: a.cycle.urgencyScore,
        preferUse: a.cycle.preferUse,
        countdown: a.countdown,
      })),
    };
  });

  app.get('/api/v1/route', async (req) => {
    const q = req.query as { include_secret?: string };
    const includeSecret = q.include_secret === 'true' || q.include_secret === '1';
    const account = await recommendRoute(req.authUser!.id, includeSecret);
    if (!account) {
      return { account: null, message: 'No account with remaining quota' };
    }
    return {
      account: {
        id: account.id,
        alias: account.alias,
        category: account.category,
        provider: account.provider,
        remaining: account.cycle.remaining,
        remainingPct: account.cycle.remainingPct,
        nextResetAt: account.cycle.nextResetAt,
        hoursUntilReset: account.cycle.hoursUntilReset,
        countdown: account.countdown,
        preferUse: account.cycle.preferUse,
        urgencyScore: account.cycle.urgencyScore,
        ...(includeSecret
          ? {
              login: account.secrets?.login ?? null,
              password: account.secrets?.password ?? null,
              apiKey: account.secrets?.apiKey ?? null,
            }
          : {}),
      },
    };
  });

  app.post('/api/v1/usage', async (req, reply) => {
    const body = (req.body ?? {}) as {
      account_id?: string;
      alias?: string;
      mode?: 'add' | 'set';
      amount?: number;
    };
    const accounts = await listAccounts(req.authUser!.id, { includeArchived: true });
    const target =
      accounts.find((a) => a.id === body.account_id) ||
      accounts.find((a) => a.alias === body.alias);
    if (!target) {
      return reply.status(404).send({ error: 'Account not found' });
    }
    if (body.amount == null || Number.isNaN(Number(body.amount))) {
      return reply.status(400).send({ error: 'amount is required' });
    }
    try {
      const account = await adjustUsage(
        req.authUser!.id,
        target.id,
        body.mode === 'set' ? 'set' : 'add',
        Number(body.amount),
      );
      return {
        account: {
          id: account.id,
          alias: account.alias,
          quotaUsed: account.quotaUsed,
          remaining: account.cycle.remaining,
          usedPct: account.cycle.usedPct,
        },
      };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });
}
