import type { FastifyInstance } from 'fastify';
import {
  detectFormat,
  importAccounts,
  importUsage,
  type ImportProgressEvent,
} from '../services/importService.js';

async function streamImport(
  reply: { raw: NodeJS.WritableStream; hijack: () => void },
  gen: AsyncGenerator<ImportProgressEvent>,
) {
  reply.hijack();
  const res = reply.raw as import('node:http').ServerResponse;
  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-cache',
    'X-Accel-Buffering': 'no',
  });

  try {
    for await (const event of gen) {
      res.write(`${JSON.stringify(event)}\n`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    res.write(
      `${JSON.stringify({
        type: 'done',
        stats: {
          total: 0,
          created: 0,
          updated: 0,
          skipped: 0,
          errors: 1,
          errorMessages: [msg],
        },
      })}\n`,
    );
  } finally {
    res.end();
  }
}

export async function importRoutes(app: FastifyInstance) {
  app.post('/api/import/accounts', async (req, reply) => {
    const body = (req.body ?? {}) as {
      format?: 'csv' | 'json';
      content?: string;
      filename?: string;
    };
    if (!body.content?.trim()) {
      return reply.status(400).send({ error: 'content is required' });
    }
    const format =
      body.format || detectFormat(body.filename || 'import.csv');
    await streamImport(reply, importAccounts(req.authUser!.id, format, body.content));
  });

  app.post('/api/import/usage', async (req, reply) => {
    const body = (req.body ?? {}) as {
      format?: 'csv' | 'json';
      content?: string;
      filename?: string;
    };
    if (!body.content?.trim()) {
      return reply.status(400).send({ error: 'content is required' });
    }
    const format =
      body.format || detectFormat(body.filename || 'import.csv');
    await streamImport(reply, importUsage(req.authUser!.id, format, body.content));
  });

  /** Sample templates for UI download */
  app.get('/api/import/templates/:kind', async (req, reply) => {
    const kind = (req.params as { kind: string }).kind;
    if (kind === 'accounts.csv') {
      reply.header('Content-Type', 'text/csv; charset=utf-8');
      reply.header('Content-Disposition', 'attachment; filename="accounts-template.csv"');
      return [
        'alias,category,provider,login,password,apiKey,billDay,billTime,quotaTotal,notes',
        'cursor-main,AI,Cursor,me@example.com,secret,sk-xxxx,15,21:00,100,',
      ].join('\n');
    }
    if (kind === 'accounts.json') {
      return [
        {
          alias: 'cursor-main',
          category: 'AI',
          provider: 'Cursor',
          login: 'me@example.com',
          password: 'secret',
          apiKey: 'sk-xxxx',
          billDay: 15,
          billTime: '21:00',
          quotaTotal: 100,
          notes: '',
        },
      ];
    }
    if (kind === 'usage.csv') {
      reply.header('Content-Type', 'text/csv; charset=utf-8');
      reply.header('Content-Disposition', 'attachment; filename="usage-template.csv"');
      return [
        'alias,yearMonth,used,quotaTotal,mode,note',
        'cursor-main,2026-11,24,100,set,',
      ].join('\n');
    }
    if (kind === 'usage.json') {
      return [
        {
          alias: 'cursor-main',
          yearMonth: '2026-11',
          used: 24,
          quotaTotal: 100,
          mode: 'set',
          note: '',
        },
      ];
    }
    return reply.status(404).send({ error: 'Unknown template' });
  });
}
