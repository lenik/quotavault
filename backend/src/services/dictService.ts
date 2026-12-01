import { prisma } from '../lib/prisma.js';
import { colorFromName, colorFromProviderName } from '../lib/colorFromName.js';
import { defaultProviderIconUrl } from '../lib/providerIcons.js';
import {
  parseDivTasks,
  serializeDivTasks,
  type DivTask,
} from '../lib/divTasks.js';
import {
  CURSOR_QUOTA_DEFS,
  parseQuotaDefsJson,
  serializeQuotaDefs,
  type QuotaDefs,
} from '../lib/quotas.js';

type SeedCat = { name: string; color: string; providers: string[] };

/** Coding / LLM providers — live under AI Coder (or legacy "AI"). */
export const AI_CODER_PROVIDERS = [
  'Cursor',
  'Claude',
  'OpenAI',
  'Gemini',
  'Ollama',
  '百炼 Coding Plan',
  'DeepSeek',
  'Kimi',
  '通义千问',
  '智谱 GLM',
  '豆包',
  '文心一言',
  'SiliconFlow',
  'Minimax',
  '腾讯混元',
  '讯飞星火',
] as const;

/** Design / image tools — AI Design only. */
export const AI_DESIGN_PROVIDERS = ['Figma', 'Fotor', 'Leonardo'] as const;

/** @deprecated use AI_CODER_PROVIDERS + AI_DESIGN_PROVIDERS */
export const AI_PROVIDERS = [...AI_CODER_PROVIDERS, ...AI_DESIGN_PROVIDERS] as const;

const DEFAULT_TREE: SeedCat[] = [
  {
    name: 'AI Coder',
    color: '#ec4899',
    providers: [...AI_CODER_PROVIDERS],
  },
  {
    name: 'AI Design',
    color: '#a855f7',
    providers: [...AI_DESIGN_PROVIDERS],
  },
  {
    name: 'Cloud',
    color: '#0ea5e9',
    providers: ['AWS', 'GCP'],
  },
  {
    name: 'Proxy',
    color: '#14b8a6',
    providers: ['Custom'],
  },
  {
    name: 'General',
    color: '#6366f1',
    providers: ['Other'],
  },
];

/** Dictionaries are system-wide. Prefer Lenik's tree as the canonical owner. */
export async function systemDictUserId(): Promise<number> {
  const preferred = await prisma.user.findUnique({ where: { username: 'lenik' } });
  if (preferred) return preferred.id;
  const grouped = await prisma.category.groupBy({
    by: ['userId'],
    _count: { _all: true },
  });
  grouped.sort((a, b) => b._count._all - a._count._all);
  if (grouped[0]) return grouped[0].userId;
  const any = await prisma.user.findFirst({ orderBy: { id: 'asc' } });
  if (!any) {
    const err = new Error('No users — cannot own dictionaries');
    (err as Error & { statusCode?: number }).statusCode = 500;
    throw err;
  }
  return any.id;
}

const CAT_NAME_ALIASES: Record<string, string> = {
  AI: 'AI Coder',
  ai: 'AI Coder',
};

const PROVIDER_NAME_ALIASES: Record<string, string> = {
  GPT: 'ChatGPT',
  gpt: 'ChatGPT',
};

let consolidatePromise: Promise<void> | null = null;

/** Remap accounts off admin's per-user dicts, keep Lenik's as the shared set. */
async function consolidateSystemDicts() {
  if (!consolidatePromise) {
    consolidatePromise = (async () => {
      const systemId = await systemDictUserId();
      const others = await prisma.user.findMany({
        where: { id: { not: systemId } },
        select: { id: true },
      });
      for (const other of others) {
        const catCount = await prisma.category.count({ where: { userId: other.id } });
        if (catCount === 0) continue;

        const sysCats = await prisma.category.findMany({ where: { userId: systemId } });
        const sysProvs = await prisma.provider.findMany({ where: { userId: systemId } });
        const sysSubs = await prisma.subscriptionType.findMany({ where: { userId: systemId } });
        const catByName = new Map(sysCats.map((c) => [c.name, c]));
        const provByName = new Map(sysProvs.map((p) => [p.name, p]));
        const subByKey = new Map(
          sysSubs.map((s) => [`${s.providerId}::${s.name}`, s]),
        );

        const otherCats = await prisma.category.findMany({ where: { userId: other.id } });
        const otherProvs = await prisma.provider.findMany({ where: { userId: other.id } });
        const otherSubs = await prisma.subscriptionType.findMany({
          where: { userId: other.id },
        });

        const catMap = new Map<number, number>();
        for (const c of otherCats) {
          const targetName = CAT_NAME_ALIASES[c.name] ?? c.name;
          const hit = catByName.get(targetName);
          if (hit) catMap.set(c.id, hit.id);
        }
        const provMap = new Map<number, number>();
        for (const p of otherProvs) {
          const targetName = PROVIDER_NAME_ALIASES[p.name] ?? p.name;
          const hit = provByName.get(targetName);
          if (hit) provMap.set(p.id, hit.id);
        }
        const subMap = new Map<number, number>();
        for (const s of otherSubs) {
          const newProvId = provMap.get(s.providerId);
          if (newProvId == null) continue;
          const hit = subByKey.get(`${newProvId}::${s.name}`);
          if (hit) subMap.set(s.id, hit.id);
        }

        const accounts = await prisma.vaultAccount.findMany({
          where: {
            OR: [
              { categoryId: { in: otherCats.map((c) => c.id) } },
              { providerId: { in: otherProvs.map((p) => p.id) } },
              { subscriptionTypeId: { in: otherSubs.map((s) => s.id) } },
            ],
          },
        });
        for (const a of accounts) {
          const data: {
            categoryId?: number | null;
            providerId?: number | null;
            subscriptionTypeId?: number | null;
          } = {};
          if (a.categoryId != null && catMap.has(a.categoryId)) {
            data.categoryId = catMap.get(a.categoryId)!;
          } else if (a.categoryId != null && otherCats.some((c) => c.id === a.categoryId)) {
            data.categoryId = null;
          }
          if (a.providerId != null && provMap.has(a.providerId)) {
            data.providerId = provMap.get(a.providerId)!;
          } else if (a.providerId != null && otherProvs.some((p) => p.id === a.providerId)) {
            data.providerId = null;
          }
          if (a.subscriptionTypeId != null && subMap.has(a.subscriptionTypeId)) {
            data.subscriptionTypeId = subMap.get(a.subscriptionTypeId)!;
          } else if (
            a.subscriptionTypeId != null &&
            otherSubs.some((s) => s.id === a.subscriptionTypeId)
          ) {
            data.subscriptionTypeId = null;
          }
          if (Object.keys(data).length > 0) {
            await prisma.vaultAccount.update({ where: { id: a.id }, data });
          }
        }

        await prisma.subscriptionType.deleteMany({ where: { userId: other.id } });
        await prisma.provider.deleteMany({ where: { userId: other.id } });
        await prisma.category.deleteMany({ where: { userId: other.id } });
      }
    })().catch((err) => {
      consolidatePromise = null;
      throw err;
    });
  }
  await consolidatePromise;
}

export async function ensureDefaultDicts(_ignoredUserId?: number) {
  await consolidateSystemDicts();
  const userId = await systemDictUserId();
  const catCount = await prisma.category.count({ where: { userId } });
  if (catCount === 0) {
    for (const [i, cat] of DEFAULT_TREE.entries()) {
      const created = await prisma.category.create({
        data: {
          userId,
          name: cat.name,
          color: colorFromName(cat.name),
          colorDerived: true,
          sortOrder: i,
        },
      });
      for (const [j, pName] of cat.providers.entries()) {
        await prisma.provider.create({
          data: {
            userId,
            categoryId: created.id,
            name: pName,
            color: colorFromProviderName(pName),
            colorDerived: true,
            sortOrder: j,
            ...(pName === 'Cursor'
              ? { quotaDefs: serializeQuotaDefs(CURSOR_QUOTA_DEFS) }
              : {}),
          },
        });
      }
    }
    const providers = await prisma.provider.findMany({ where: { userId } });
    for (const p of providers) {
      await seedPlansForProvider(userId, p.id, p.name);
    }
    return;
  }

  // Existing users: fill missing providers + keep AI Design = Figma/Fotor/Leonardo only.
  // Plan seeds run on provider create / subscription list — not here (avoids races).
  await ensureAiProviders(userId);
  await ensureCursorQuotaDefs(userId);
}

/** Seed Cursor provider quota labels when missing. */
async function ensureCursorQuotaDefs(userId: number) {
  const rows = await prisma.provider.findMany({
    where: { userId, name: 'Cursor' },
    select: { id: true, quotaDefs: true },
  });
  const payload = serializeQuotaDefs(CURSOR_QUOTA_DEFS);
  for (const row of rows) {
    if (row.quotaDefs) continue;
    await prisma.provider.update({
      where: { id: row.id },
      data: { quotaDefs: payload },
    });
  }
}

function findCoderCategory<T extends { id: number; name: string }>(cats: T[]) {
  return (
    cats.find((c) => /^AI\s*Coder$/i.test(c.name)) ||
    cats.find((c) => c.name === 'AI') ||
    cats.find((c) => /^AI$/i.test(c.name))
  );
}

function findDesignCategory<T extends { id: number; name: string }>(cats: T[]) {
  return (
    cats.find((c) => /^AI\s*Design$/i.test(c.name)) ||
    cats.find((c) => /^AIGC$/i.test(c.name))
  );
}

async function ensureProvidersInCategory(
  userId: number,
  categoryId: number,
  names: readonly string[],
) {
  const existing = await prisma.provider.findMany({
    where: { userId, categoryId },
    select: { name: true },
  });
  const have = new Set(existing.map((p) => p.name));
  let sortOrder = existing.length;
  for (const name of names) {
    if (have.has(name)) continue;
    await prisma.provider.create({
      data: {
        userId,
        categoryId,
        name,
        color: colorFromProviderName(name),
        colorDerived: true,
        sortOrder: sortOrder++,
        ...(name === 'Cursor'
          ? { quotaDefs: serializeQuotaDefs(CURSOR_QUOTA_DEFS) }
          : {}),
      },
    });
  }
}

/**
 * AI Design must only hold Figma / Fotor / Leonardo.
 * Extra providers (e.g. Cursor) are merged into AI Coder when a twin exists, else moved.
 */
async function reconcileAiDesignCategory(userId: number) {
  const cats = await prisma.category.findMany({ where: { userId } });
  const design = findDesignCategory(cats);
  const coder = findCoderCategory(cats);
  if (!design) return;

  const designOnly = new Set<string>(AI_DESIGN_PROVIDERS);
  const inDesign = await prisma.provider.findMany({
    where: { userId, categoryId: design.id },
  });

  for (const p of inDesign) {
    if (designOnly.has(p.name)) continue;
    if (coder) {
      const twin = await prisma.provider.findFirst({
        where: { userId, categoryId: coder.id, name: p.name, NOT: { id: p.id } },
      });
      if (twin) {
        await mergeProviders(userId, p.id, twin.id, coder.id);
        continue;
      }
      await prisma.provider.update({
        where: { id: p.id },
        data: { categoryId: coder.id },
      });
      await prisma.vaultAccount.updateMany({
        where: { userId, providerId: p.id },
        data: { categoryId: coder.id },
      });
    } else {
      // No coder category — archive stray coding providers out of Design.
      await prisma.provider.update({
        where: { id: p.id },
        data: { archived: true },
      });
    }
  }

  // Ensure the three design tools exist under Design (move from coder if needed).
  for (const name of AI_DESIGN_PROVIDERS) {
    const here = await prisma.provider.findFirst({
      where: { userId, categoryId: design.id, name },
    });
    if (here) continue;
    const elsewhere = coder
      ? await prisma.provider.findFirst({
          where: { userId, categoryId: coder.id, name },
        })
      : null;
    if (elsewhere) {
      await prisma.provider.update({
        where: { id: elsewhere.id },
        data: { categoryId: design.id },
      });
      await prisma.vaultAccount.updateMany({
        where: { userId, providerId: elsewhere.id },
        data: { categoryId: design.id },
      });
    } else {
      await prisma.provider.create({
        data: {
          userId,
          categoryId: design.id,
          name,
          color: colorFromProviderName(name),
          colorDerived: true,
        },
      });
    }
  }
}

/** Add missing seeded providers under AI Coder / AI Design (if those categories exist). */
export async function ensureAiProviders(userId: number) {
  const cats = await prisma.category.findMany({ where: { userId } });
  const coder = findCoderCategory(cats);
  const design = findDesignCategory(cats);
  if (coder) {
    await ensureProvidersInCategory(userId, coder.id, AI_CODER_PROVIDERS);
  }
  if (design) {
    await ensureProvidersInCategory(userId, design.id, AI_DESIGN_PROVIDERS);
    await reconcileAiDesignCategory(userId);
  }
}

function mapCategory(row: {
  code: string;
  name: string;
  color: string;
  colorDerived?: boolean;
  sortOrder: number;
  archived: boolean;
}) {
  const derived = row.colorDerived !== false;
  return {
    id: row.code,
    name: row.name,
    color: derived ? colorFromName(row.name) : row.color,
    colorDerived: derived,
    sortOrder: row.sortOrder,
    archived: row.archived,
  };
}

function mapProvider(row: {
  code: string;
  name: string;
  color: string;
  colorDerived?: boolean;
  icon?: string | null;
  quotaDefs?: string | null;
  divTasks?: string | null;
  sortOrder: number;
  archived: boolean;
  updatedAt?: Date;
  category?: { code: string; name: string } | null;
  categoryId?: number;
}) {
  const v = row.updatedAt ? `?v=${row.updatedAt.getTime()}` : '';
  const derived = row.colorDerived !== false;
  return {
    id: row.code,
    name: row.name,
    color: derived ? colorFromProviderName(row.name) : row.color,
    colorDerived: derived,
    iconUrl: row.icon
      ? `/api/media/provider-icons/${row.code}${v}`
      : defaultProviderIconUrl(row.name),
    quotaDefs: parseQuotaDefsJson(row.quotaDefs),
    divTasks: parseDivTasks(row.divTasks),
    sortOrder: row.sortOrder,
    archived: row.archived,
    categoryId: row.category?.code ?? null,
    categoryName: row.category?.name ?? null,
  };
}

function mapSubscription(row: {
  code: string;
  name: string;
  fee: number;
  currency: string;
  billingPeriod: string;
  sortOrder: number;
  archived: boolean;
  provider?: { code: string; name: string } | null;
}) {
  return {
    id: row.code,
    name: row.name,
    fee: row.fee,
    currency: row.currency,
    billingPeriod: row.billingPeriod,
    sortOrder: row.sortOrder,
    archived: row.archived,
    providerId: row.provider?.code ?? null,
    providerName: row.provider?.name ?? null,
    label: formatSubscriptionLabel(row),
  };
}

export function formatSubscriptionLabel(row: {
  name: string;
  fee: number;
  currency: string;
  billingPeriod: string;
}): string {
  const period =
    row.billingPeriod === 'year'
      ? '/yr'
      : row.billingPeriod === 'once'
        ? ''
        : '/mo';
  const sym =
    row.currency === 'CNY' || row.currency === 'RMB'
      ? '¥'
      : row.currency === 'EUR'
        ? '€'
        : '$';
  const fee =
    row.fee === 0
      ? `${sym}0`
      : `${sym}${Number.isInteger(row.fee) ? row.fee : row.fee.toFixed(2)}`;
  return `${row.name} · ${fee}${period}`;
}

export type PlanSeed = {
  name: string;
  fee: number;
  currency: string;
  billingPeriod: string;
  /** Seed as archived (retired legacy tiers). */
  archived?: boolean;
  /** Do not auto-generate an annual twin (e.g. already annual-billed monthly quote). */
  skipAutoAnnual?: boolean;
};

/** Fallback when a provider has no branded plan list. */
export const PROVIDER_PLAN_TEMPLATES: PlanSeed[] = [
  { name: 'Free', fee: 0, currency: 'USD', billingPeriod: 'month' },
  { name: 'Pro', fee: 20, currency: 'USD', billingPeriod: 'month' },
  { name: 'Pro annual', fee: 192, currency: 'USD', billingPeriod: 'year' },
];

/** Real-ish public list prices per provider (editable in UI). */
export const PROVIDER_PLANS: Record<string, PlanSeed[]> = {
  Cursor: [
    { name: 'Hobby', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Plus', fee: 8, currency: 'USD', billingPeriod: 'month' },
    { name: 'Plus annual', fee: 80, currency: 'USD', billingPeriod: 'year' },
    { name: 'Premium', fee: 30, currency: 'USD', billingPeriod: 'month' },
    { name: 'Premium annual', fee: 300, currency: 'USD', billingPeriod: 'year' },
    { name: 'Super', fee: 100, currency: 'USD', billingPeriod: 'month' },
    { name: 'Super annual', fee: 1000, currency: 'USD', billingPeriod: 'year' },
    { name: 'Ultra', fee: 200, currency: 'USD', billingPeriod: 'month' },
    { name: 'Ultra annual', fee: 2000, currency: 'USD', billingPeriod: 'year' },
    { name: 'Business', fee: 40, currency: 'USD', billingPeriod: 'month' },
    { name: 'Business annual', fee: 384, currency: 'USD', billingPeriod: 'year' },
    // Legacy tiers (kept for existing accounts)
    { name: 'Pro', fee: 20, currency: 'USD', billingPeriod: 'month', archived: true },
    { name: 'Pro annual', fee: 192, currency: 'USD', billingPeriod: 'year', archived: true },
    { name: 'Pro+', fee: 60, currency: 'USD', billingPeriod: 'month', archived: true },
    { name: 'Pro+ annual', fee: 576, currency: 'USD', billingPeriod: 'year', archived: true },
  ],
  Figma: [
    { name: 'Starter', fee: 0, currency: 'USD', billingPeriod: 'month' },
    // Professional — monthly list vs annual (Full $16/mo → $192/yr)
    { name: 'Professional Full', fee: 20, currency: 'USD', billingPeriod: 'month' },
    { name: 'Professional Full annual', fee: 192, currency: 'USD', billingPeriod: 'year' },
    { name: 'Professional Dev', fee: 12, currency: 'USD', billingPeriod: 'month' },
    { name: 'Professional Dev annual', fee: 144, currency: 'USD', billingPeriod: 'year' },
    { name: 'Professional Collab', fee: 3, currency: 'USD', billingPeriod: 'month' },
    { name: 'Professional Collab annual', fee: 36, currency: 'USD', billingPeriod: 'year' },
    // Organization / Enterprise — annual billing only (quoted as $/mo)
    {
      name: 'Organization Full',
      fee: 55,
      currency: 'USD',
      billingPeriod: 'month',
      skipAutoAnnual: true,
    },
    {
      name: 'Organization Dev',
      fee: 25,
      currency: 'USD',
      billingPeriod: 'month',
      skipAutoAnnual: true,
    },
    {
      name: 'Organization Collab',
      fee: 5,
      currency: 'USD',
      billingPeriod: 'month',
      skipAutoAnnual: true,
    },
    {
      name: 'Enterprise Full',
      fee: 90,
      currency: 'USD',
      billingPeriod: 'month',
      skipAutoAnnual: true,
    },
    {
      name: 'Enterprise Dev',
      fee: 35,
      currency: 'USD',
      billingPeriod: 'month',
      skipAutoAnnual: true,
    },
    {
      name: 'Enterprise Collab',
      fee: 5,
      currency: 'USD',
      billingPeriod: 'month',
      skipAutoAnnual: true,
    },
    // Legacy single-seat / auto-annual names
    { name: 'Professional', fee: 16, currency: 'USD', billingPeriod: 'month', archived: true },
    { name: 'Professional annual', fee: 192, currency: 'USD', billingPeriod: 'year', archived: true },
    { name: 'Organization', fee: 55, currency: 'USD', billingPeriod: 'month', archived: true },
    { name: 'Organization annual', fee: 550, currency: 'USD', billingPeriod: 'year', archived: true },
    { name: 'Enterprise', fee: 90, currency: 'USD', billingPeriod: 'month', archived: true },
    { name: 'Enterprise annual', fee: 900, currency: 'USD', billingPeriod: 'year', archived: true },
  ],
  Claude: [
    { name: 'Free', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Pro', fee: 20, currency: 'USD', billingPeriod: 'month' },
    { name: 'Max 5x', fee: 100, currency: 'USD', billingPeriod: 'month' },
    { name: 'Max 20x', fee: 200, currency: 'USD', billingPeriod: 'month' },
    { name: 'Team', fee: 30, currency: 'USD', billingPeriod: 'month' },
  ],
  OpenAI: [
    { name: 'Free', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Plus', fee: 20, currency: 'USD', billingPeriod: 'month' },
    { name: 'Pro', fee: 200, currency: 'USD', billingPeriod: 'month' },
    { name: 'Team', fee: 30, currency: 'USD', billingPeriod: 'month' },
    { name: 'API pay-as-you-go', fee: 0, currency: 'USD', billingPeriod: 'month' },
  ],
  Gemini: [
    { name: 'Free', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'AI Pro', fee: 19.99, currency: 'USD', billingPeriod: 'month' },
    { name: 'AI Ultra', fee: 249.99, currency: 'USD', billingPeriod: 'month' },
  ],
  Fotor: [
    { name: 'Free', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Pro', fee: 8.99, currency: 'USD', billingPeriod: 'month' },
    { name: 'Pro+', fee: 19.99, currency: 'USD', billingPeriod: 'month' },
  ],
  Leonardo: [
    { name: 'Free', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Apprentice', fee: 12, currency: 'USD', billingPeriod: 'month' },
    { name: 'Artisan', fee: 30, currency: 'USD', billingPeriod: 'month' },
    { name: 'Maestro', fee: 60, currency: 'USD', billingPeriod: 'month' },
  ],
  Ollama: [
    { name: 'Local free', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Cloud', fee: 20, currency: 'USD', billingPeriod: 'month' },
  ],
  '百炼 Coding Plan': [
    { name: '免费额度', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: '按量计费', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: 'Coding Plan', fee: 99, currency: 'CNY', billingPeriod: 'month' },
  ],
  DeepSeek: [
    { name: 'Free', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'API pay-as-you-go', fee: 0, currency: 'USD', billingPeriod: 'month' },
  ],
  Kimi: [
    { name: '免费版', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: '会员月卡', fee: 49, currency: 'CNY', billingPeriod: 'month' },
    { name: '会员年卡', fee: 399, currency: 'CNY', billingPeriod: 'year' },
  ],
  通义千问: [
    { name: '免费版', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: 'Plus', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: '按量计费', fee: 0, currency: 'CNY', billingPeriod: 'month' },
  ],
  '智谱 GLM': [
    { name: '免费版', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: 'GLM Coding Plan', fee: 49, currency: 'CNY', billingPeriod: 'month' },
    { name: '按量计费', fee: 0, currency: 'CNY', billingPeriod: 'month' },
  ],
  豆包: [
    { name: '免费版', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: '会员', fee: 39, currency: 'CNY', billingPeriod: 'month' },
    { name: '按量计费', fee: 0, currency: 'CNY', billingPeriod: 'month' },
  ],
  文心一言: [
    { name: '免费版', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: '会员', fee: 59.9, currency: 'CNY', billingPeriod: 'month' },
  ],
  SiliconFlow: [
    { name: 'Free credits', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Pay-as-you-go', fee: 0, currency: 'USD', billingPeriod: 'month' },
  ],
  Minimax: [
    { name: 'Free', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Pay-as-you-go', fee: 0, currency: 'USD', billingPeriod: 'month' },
  ],
  腾讯混元: [
    { name: '免费额度', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: '按量计费', fee: 0, currency: 'CNY', billingPeriod: 'month' },
  ],
  讯飞星火: [
    { name: '免费版', fee: 0, currency: 'CNY', billingPeriod: 'month' },
    { name: '星火会员', fee: 39.9, currency: 'CNY', billingPeriod: 'month' },
  ],
  AWS: [
    { name: 'Free Tier', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Pay-as-you-go', fee: 0, currency: 'USD', billingPeriod: 'month' },
  ],
  GCP: [
    { name: 'Free Tier', fee: 0, currency: 'USD', billingPeriod: 'month' },
    { name: 'Pay-as-you-go', fee: 0, currency: 'USD', billingPeriod: 'month' },
  ],
  Custom: [
    { name: 'Custom', fee: 0, currency: 'USD', billingPeriod: 'month' },
  ],
  Other: [
    { name: 'Other', fee: 0, currency: 'USD', billingPeriod: 'month' },
  ],
};

const LEGACY_GENERIC_NAMES = new Set([
  'Free',
  'Pro monthly',
  'Pro annual',
  'Pro',
]);

/** Ensure every plan set includes year billing for each paid monthly tier. */
function withAnnualPlans(plans: PlanSeed[]): PlanSeed[] {
  const out = [...plans];
  const names = new Set(out.map((p) => p.name));
  const hasCjk = plans.some((p) => /[\u4e00-\u9fff]/.test(p.name));
  for (const p of plans) {
    if (p.billingPeriod !== 'month' || !(p.fee > 0) || p.skipAutoAnnual) continue;
    const annualName = hasCjk ? `${p.name}·年付` : `${p.name} annual`;
    if (names.has(annualName)) continue;
    // Already has a dedicated year row covering this brand (e.g. 会员年卡).
    if (
      out.some(
        (x) =>
          x.billingPeriod === 'year' &&
          (x.name.includes(p.name) || p.name.includes(x.name.replace(/年卡|年付|annual/gi, '').trim())),
      )
    ) {
      continue;
    }
    out.push({
      name: annualName,
      fee: Math.round(p.fee * 10 * 100) / 100,
      currency: p.currency,
      billingPeriod: 'year',
    });
    names.add(annualName);
  }
  if (!out.some((p) => p.billingPeriod === 'year')) {
    const cur = plans[0]?.currency || 'USD';
    out.push({
      name: hasCjk ? '年付' : 'Annual',
      fee: 0,
      currency: cur,
      billingPeriod: 'year',
    });
  }
  return out;
}

export function plansForProvider(name: string): PlanSeed[] {
  return withAnnualPlans(PROVIDER_PLANS[name] ?? PROVIDER_PLAN_TEMPLATES);
}

/** No global subscriptions — plans live under each provider. */
export async function ensureSubscriptionTypes(_userId: number) {
  /* intentionally empty */
}

function isUniqueConflict(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    'code' in e &&
    (e as { code?: string }).code === 'P2002'
  );
}

async function seedPlansForProvider(userId: number, providerId: number, providerName?: string) {
  const name =
    providerName ??
    (await prisma.provider.findUnique({ where: { id: providerId } }))?.name ??
    '';
  const plans = plansForProvider(name);
  let existing = await prisma.subscriptionType.findMany({
    where: { userId, providerId },
    select: {
      id: true,
      name: true,
      fee: true,
      currency: true,
      billingPeriod: true,
      archived: true,
    },
  });

  // Replace only the old generic Free / Pro monthly / Pro annual set.
  const onlyLegacy =
    existing.length > 0 &&
    existing.length <= 3 &&
    existing.every((e) => LEGACY_GENERIC_NAMES.has(e.name));
  if (onlyLegacy) {
    await prisma.subscriptionType.deleteMany({
      where: { userId, providerId, id: { in: existing.map((e) => e.id) } },
    });
  }

  // Re-read after possible legacy wipe / concurrent seeds.
  existing = await prisma.subscriptionType.findMany({
    where: { userId, providerId },
    select: {
      id: true,
      name: true,
      fee: true,
      currency: true,
      billingPeriod: true,
      archived: true,
    },
  });
  const have = new Map(existing.map((e) => [e.name, e]));
  let sortOrder = existing.length;
  for (const s of plans) {
    const wantArchived = Boolean(s.archived);
    const row = have.get(s.name);
    if (row) {
      // Keep list prices / retired flags accurate.
      if (
        row.fee !== s.fee ||
        row.currency !== s.currency ||
        row.billingPeriod !== s.billingPeriod ||
        row.archived !== wantArchived
      ) {
        await prisma.subscriptionType.update({
          where: { id: row.id },
          data: {
            fee: s.fee,
            currency: s.currency,
            billingPeriod: s.billingPeriod,
            archived: wantArchived,
          },
        });
      }
      continue;
    }
    try {
      await prisma.subscriptionType.create({
        data: {
          userId,
          providerId,
          name: s.name,
          fee: s.fee,
          currency: s.currency,
          billingPeriod: s.billingPeriod,
          archived: wantArchived,
          sortOrder: sortOrder++,
        },
      });
      have.set(s.name, {
        id: -1,
        name: s.name,
        fee: s.fee,
        currency: s.currency,
        billingPeriod: s.billingPeriod,
        archived: wantArchived,
      });
    } catch (e) {
      // Parallel listCategories/providers/subscriptions often race here.
      if (!isUniqueConflict(e)) throw e;
      have.set(s.name, {
        id: -1,
        name: s.name,
        fee: s.fee,
        currency: s.currency,
        billingPeriod: s.billingPeriod,
        archived: wantArchived,
      });
    }
  }
}

/** Merge real plan seeds for every provider (safe to re-run). */
export async function ensureAllProviderPlans(userId: number) {
  userId = await systemDictUserId();
  const providers = await prisma.provider.findMany({ where: { userId } });
  for (const p of providers) {
    await seedPlansForProvider(userId, p.id, p.name);
  }
}

export async function listCategories(userId: number, includeArchived = false) {
  userId = await systemDictUserId();
  await ensureDefaultDicts(userId);
  const rows = await prisma.category.findMany({
    where: { userId, ...(includeArchived ? {} : { archived: false }) },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return rows.map(mapCategory);
}

export async function listProviders(
  userId: number,
  opts?: { includeArchived?: boolean; categoryId?: string | null },
) {
  userId = await systemDictUserId();
  await ensureDefaultDicts(userId);
  let categoryDbId: number | undefined;
  if (opts?.categoryId) {
    const cat = await prisma.category.findFirst({
      where: { userId, code: opts.categoryId },
    });
    categoryDbId = cat?.id;
  }
  const rows = await prisma.provider.findMany({
    where: {
      userId,
      ...(opts?.includeArchived ? {} : { archived: false }),
      ...(categoryDbId != null ? { categoryId: categoryDbId } : {}),
    },
    include: { category: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return rows.map(mapProvider);
}

export async function createCategory(
  userId: number,
  input: { name: string; color?: string; colorDerived?: boolean },
) {
  userId = await systemDictUserId();
  const n = input.name.trim();
  if (!n) {
    const err = new Error('Name is required');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const derived = input.colorDerived !== false && !input.color?.trim();
  try {
    const row = await prisma.category.create({
      data: {
        userId,
        name: n,
        color: input.color?.trim() || colorFromName(n),
        colorDerived: input.colorDerived ?? derived,
      },
    });
    return mapCategory(row);
  } catch {
    const err = new Error('Category already exists');
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }
}

export async function createProvider(
  userId: number,
  input: { name: string; categoryId: string; color?: string; colorDerived?: boolean },
) {
  userId = await systemDictUserId();
  const n = input.name.trim();
  if (!n) {
    const err = new Error('Name is required');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const cat = await prisma.category.findFirst({
    where: { userId, code: input.categoryId },
  });
  if (!cat) {
    const err = new Error('Category not found');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const derived = input.colorDerived !== false && !input.color?.trim();
  try {
    const row = await prisma.provider.create({
      data: {
        userId,
        categoryId: cat.id,
        name: n,
        color: input.color?.trim() || colorFromProviderName(n),
        colorDerived: input.colorDerived ?? derived,
      },
      include: { category: true },
    });
    await seedPlansForProvider(userId, row.id, row.name);
    return mapProvider(row);
  } catch {
    const err = new Error('Provider already exists in this category');
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }
}

export async function updateCategory(
  userId: number,
  code: string,
  data: {
    name?: string;
    color?: string;
    colorDerived?: boolean;
    sortOrder?: number;
    archived?: boolean;
  },
) {
  userId = await systemDictUserId();
  const existing = await prisma.category.findFirst({ where: { code, userId } });
  if (!existing) {
    const err = new Error('Category not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  if (data.name != null && !data.name.trim()) {
    const err = new Error('Name is required');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const nextName = data.name != null ? data.name.trim() : existing.name;
  let colorPatch: { color?: string; colorDerived?: boolean } = {};
  if (data.colorDerived === true) {
    colorPatch = { colorDerived: true, color: colorFromName(nextName) };
  } else if (data.color != null) {
    colorPatch = {
      colorDerived: false,
      color: data.color.trim() || existing.color,
    };
  } else if (data.colorDerived === false) {
    colorPatch = { colorDerived: false };
  } else if (data.name != null && existing.colorDerived) {
    colorPatch = { color: colorFromName(nextName) };
  }
  try {
    const row = await prisma.category.update({
      where: { id: existing.id },
      data: {
        ...(data.name != null ? { name: data.name.trim() } : {}),
        ...colorPatch,
        ...(data.sortOrder != null ? { sortOrder: data.sortOrder } : {}),
        ...(data.archived != null ? { archived: data.archived } : {}),
      },
    });
    return mapCategory(row);
  } catch (e) {
    if (data.name != null) {
      const err = new Error('Category already exists');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    throw e;
  }
}

export async function updateProvider(
  userId: number,
  code: string,
  data: {
    name?: string;
    color?: string;
    colorDerived?: boolean;
    categoryId?: string;
    sortOrder?: number;
    archived?: boolean;
    quotaDefs?: QuotaDefs | null;
    divTasks?: DivTask[] | null;
  },
) {
  userId = await systemDictUserId();
  const existing = await prisma.provider.findFirst({ where: { code, userId } });
  if (!existing) {
    const err = new Error('Provider not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  if (data.name != null && !data.name.trim()) {
    const err = new Error('Name is required');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  let categoryId = existing.categoryId;
  if (data.categoryId) {
    const cat = await prisma.category.findFirst({
      where: { userId, code: data.categoryId },
    });
    if (!cat) {
      const err = new Error('Category not found');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    categoryId = cat.id;
  }
  const nextName = data.name != null ? data.name.trim() : existing.name;
  let colorPatch: { color?: string; colorDerived?: boolean } = {};
  if (data.colorDerived === true) {
    colorPatch = { colorDerived: true, color: colorFromProviderName(nextName) };
  } else if (data.color != null) {
    colorPatch = {
      colorDerived: false,
      color: data.color.trim() || existing.color,
    };
  } else if (data.colorDerived === false) {
    colorPatch = { colorDerived: false };
  } else if (data.name != null && existing.colorDerived) {
    colorPatch = { color: colorFromProviderName(nextName) };
  }
  try {
    const row = await prisma.provider.update({
      where: { id: existing.id },
      data: {
        categoryId,
        ...(data.name != null ? { name: data.name.trim() } : {}),
        ...colorPatch,
        ...(data.sortOrder != null ? { sortOrder: data.sortOrder } : {}),
        ...(data.archived != null ? { archived: data.archived } : {}),
        ...(data.quotaDefs !== undefined
          ? { quotaDefs: serializeQuotaDefs(data.quotaDefs) }
          : {}),
        ...(data.divTasks !== undefined
          ? { divTasks: serializeDivTasks(data.divTasks) }
          : {}),
      },
      include: { category: true },
    });
    return mapProvider(row);
  } catch (e) {
    if (!isUniqueConflict(e)) throw e;
    // Same name already in target category → merge into that provider.
    if (!(data.name != null || data.categoryId)) throw e;
    const conflict = await prisma.provider.findFirst({
      where: {
        userId,
        categoryId,
        name: nextName,
        NOT: { id: existing.id },
      },
      include: { category: true },
    });
    if (!conflict) {
      const err = new Error('Provider already exists in this category');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    await mergeProviders(userId, existing.id, conflict.id, categoryId);
    const merged = await prisma.provider.findFirst({
      where: { id: conflict.id },
      include: { category: true },
    });
    return mapProvider(merged!);
  }
}

/** Move accounts/subs from source provider into target, then delete source. */
async function mergeProviders(
  userId: number,
  sourceId: number,
  targetId: number,
  categoryId: number,
) {
  await prisma.vaultAccount.updateMany({
    where: { userId, providerId: sourceId },
    data: { providerId: targetId, categoryId },
  });

  const targetSubs = await prisma.subscriptionType.findMany({
    where: { userId, providerId: targetId },
  });
  const targetByName = new Map(targetSubs.map((s) => [s.name, s]));
  const sourceSubs = await prisma.subscriptionType.findMany({
    where: { userId, providerId: sourceId },
  });

  for (const s of sourceSubs) {
    const twin = targetByName.get(s.name);
    if (twin) {
      await prisma.vaultAccount.updateMany({
        where: { subscriptionTypeId: s.id },
        data: { subscriptionTypeId: twin.id },
      });
      await prisma.subscriptionType.delete({ where: { id: s.id } });
    } else {
      await prisma.subscriptionType.update({
        where: { id: s.id },
        data: { providerId: targetId },
      });
    }
  }

  await prisma.provider.delete({ where: { id: sourceId } });
}

export async function deleteCategory(userId: number, code: string) {
  userId = await systemDictUserId();
  const existing = await prisma.category.findFirst({ where: { code, userId } });
  if (!existing) {
    const err = new Error('Category not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const accountRefs = await prisma.vaultAccount.count({
    where: { categoryId: existing.id },
  });
  if (accountRefs > 0) {
    const err = new Error('Category is in use by accounts');
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }
  // Cascade unused providers (and their subscription types) then delete category.
  const providers = await prisma.provider.findMany({
    where: { categoryId: existing.id, userId },
    select: { id: true },
  });
  for (const p of providers) {
    const used = await prisma.vaultAccount.count({ where: { providerId: p.id } });
    if (used > 0) {
      const err = new Error('Category has providers still linked to accounts');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
  }
  await prisma.subscriptionType.deleteMany({
    where: { userId, providerId: { in: providers.map((p) => p.id) } },
  });
  await prisma.provider.deleteMany({
    where: { categoryId: existing.id, userId },
  });
  await prisma.category.delete({ where: { id: existing.id } });
  return { deleted: true };
}

export async function deleteProvider(userId: number, code: string) {
  userId = await systemDictUserId();
  const existing = await prisma.provider.findFirst({ where: { code, userId } });
  if (!existing) {
    const err = new Error('Provider not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const linked = await prisma.vaultAccount.count({
    where: { providerId: existing.id },
  });
  if (linked > 0) {
    const err = new Error('Provider is in use by accounts');
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }
  await prisma.subscriptionType.deleteMany({
    where: { userId, providerId: existing.id },
  });
  await prisma.provider.delete({ where: { id: existing.id } });
  return { deleted: true };
}

export async function resolveCategoryId(userId: number, nameOrCode?: string | null) {
  userId = await systemDictUserId();
  if (!nameOrCode?.trim()) return null;
  const v = nameOrCode.trim();
  const byCode = await prisma.category.findFirst({ where: { userId, code: v } });
  if (byCode) return byCode.id;
  const byName = await prisma.category.findFirst({ where: { userId, name: v } });
  if (byName) return byName.id;
  const created = await prisma.category.create({
    data: { userId, name: v, color: '#6366f1' },
  });
  return created.id;
}

export async function resolveProviderId(
  userId: number,
  nameOrCode?: string | null,
  categoryId?: number | null,
) {
  userId = await systemDictUserId();
  if (!nameOrCode?.trim()) return null;
  const v = nameOrCode.trim();
  const byCode = await prisma.provider.findFirst({ where: { userId, code: v } });
  if (byCode) return byCode.id;
  if (categoryId) {
    const byName = await prisma.provider.findFirst({
      where: { userId, categoryId, name: v },
    });
    if (byName) return byName.id;
    const created = await prisma.provider.create({
      data: { userId, categoryId, name: v, color: colorFromProviderName(v) },
    });
    return created.id;
  }
  return null;
}

export async function listSubscriptionTypes(
  userId: number,
  opts?: { includeArchived?: boolean; providerId?: string | null },
) {
  userId = await systemDictUserId();
  await ensureDefaultDicts(userId);
  let providerDbId: number | undefined;
  if (opts?.providerId) {
    const p = await prisma.provider.findFirst({
      where: { userId, code: opts.providerId },
    });
    if (p) {
      await seedPlansForProvider(userId, p.id, p.name);
      providerDbId = p.id;
    } else {
      providerDbId = -1;
    }
  }
  const rows = await prisma.subscriptionType.findMany({
    where: {
      userId,
      ...(opts?.includeArchived ? {} : { archived: false }),
      ...(providerDbId != null ? { providerId: providerDbId } : {}),
    },
    include: { provider: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return rows.map(mapSubscription);
}

export async function createSubscriptionType(
  userId: number,
  input: {
    name: string;
    fee?: number;
    currency?: string;
    billingPeriod?: string;
    providerId?: string | null;
  },
) {
  userId = await systemDictUserId();
  const n = input.name.trim();
  if (!n) {
    const err = new Error('Name is required');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (!input.providerId) {
    const err = new Error('providerId is required');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const p = await prisma.provider.findFirst({
    where: { userId, code: input.providerId },
  });
  if (!p) {
    const err = new Error('Provider not found');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const period = normalizeBillingPeriod(input.billingPeriod);
  try {
    const row = await prisma.subscriptionType.create({
      data: {
        userId,
        name: n,
        fee: Math.max(0, Number(input.fee ?? 0) || 0),
        currency: (input.currency || 'USD').trim().toUpperCase().slice(0, 8),
        billingPeriod: period,
        providerId: p.id,
      },
      include: { provider: true },
    });
    return mapSubscription(row);
  } catch {
    const err = new Error('Subscription type already exists');
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }
}

export async function updateSubscriptionType(
  userId: number,
  code: string,
  data: {
    name?: string;
    fee?: number;
    currency?: string;
    billingPeriod?: string;
    providerId?: string | null;
    sortOrder?: number;
    archived?: boolean;
  },
) {
  userId = await systemDictUserId();
  const existing = await prisma.subscriptionType.findFirst({
    where: { code, userId },
  });
  if (!existing) {
    const err = new Error('Subscription type not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  if (data.name != null && !data.name.trim()) {
    const err = new Error('Name is required');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  let providerId = existing.providerId;
  if (data.providerId !== undefined) {
    if (!data.providerId) {
      const err = new Error('providerId is required');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    const p = await prisma.provider.findFirst({
      where: { userId, code: data.providerId },
    });
    if (!p) {
      const err = new Error('Provider not found');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    providerId = p.id;
  }
  try {
    const row = await prisma.subscriptionType.update({
      where: { id: existing.id },
      data: {
        providerId,
        ...(data.name != null ? { name: data.name.trim() } : {}),
        ...(data.fee != null ? { fee: Math.max(0, Number(data.fee) || 0) } : {}),
        ...(data.currency != null
          ? { currency: data.currency.trim().toUpperCase().slice(0, 8) || 'USD' }
          : {}),
        ...(data.billingPeriod != null
          ? { billingPeriod: normalizeBillingPeriod(data.billingPeriod) }
          : {}),
        ...(data.sortOrder != null ? { sortOrder: data.sortOrder } : {}),
        ...(data.archived != null ? { archived: data.archived } : {}),
      },
      include: { provider: true },
    });
    return mapSubscription(row);
  } catch (e) {
    if (data.name != null) {
      const err = new Error('Subscription type already exists');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    throw e;
  }
}

export async function deleteSubscriptionType(userId: number, code: string) {
  userId = await systemDictUserId();
  const existing = await prisma.subscriptionType.findFirst({
    where: { code, userId },
  });
  if (!existing) {
    const err = new Error('Subscription type not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const linked = await prisma.vaultAccount.count({
    where: { subscriptionTypeId: existing.id },
  });
  if (linked > 0) {
    await prisma.subscriptionType.update({
      where: { id: existing.id },
      data: { archived: true },
    });
    return { archived: true };
  }
  await prisma.subscriptionType.delete({ where: { id: existing.id } });
  return { deleted: true };
}

function normalizeBillingPeriod(raw?: string | null): string {
  const v = (raw || 'month').trim().toLowerCase();
  if (v === 'year' || v === 'annual' || v === 'yr') return 'year';
  if (v === 'once' || v === 'lifetime' || v === 'one-time') return 'once';
  return 'month';
}
