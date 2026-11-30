import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** web/public/provider-icons */
export const PROVIDER_ICONS_DIR = path.resolve(
  __dirname,
  '../../../web/public/provider-icons',
);

/** Map provider display name → icon slug (file basename without ext). */
export const PROVIDER_ICON_SLUGS: Record<string, string> = {
  cursor: 'cursor',
  figma: 'figma',
  claude: 'claude',
  openai: 'openai',
  gpt: 'openai',
  gemini: 'gemini',
  fotor: 'fotor',
  leonardo: 'leonardo',
  ollama: 'ollama',
  '百炼 coding plan': 'bailian',
  百炼: 'bailian',
  deepseek: 'deepseek',
  kimi: 'kimi',
  通义千问: 'qwen',
  qwen: 'qwen',
  '智谱 glm': 'zhipu',
  智谱: 'zhipu',
  豆包: 'doubao',
  文心一言: 'ernie',
  siliconflow: 'siliconflow',
  minimax: 'minimax',
  腾讯混元: 'hunyuan',
  讯飞星火: 'spark',
  aws: 'aws',
  gcp: 'gcp',
  custom: 'custom',
  other: 'other',
};

export function providerIconSlug(name: string): string | null {
  const key = name.trim().toLowerCase();
  if (PROVIDER_ICON_SLUGS[key]) return PROVIDER_ICON_SLUGS[key]!;
  // fuzzy: first token
  const first = key.split(/\s+/)[0] || '';
  return PROVIDER_ICON_SLUGS[first] ?? null;
}

export function defaultProviderIconUrl(name: string): string | null {
  const slug = providerIconSlug(name);
  if (!slug) return null;
  // Prefer downloaded raster logos when present; fall back to bundled SVG marks.
  for (const ext of ['png', 'webp', 'ico', 'svg']) {
    const file = path.join(PROVIDER_ICONS_DIR, `${slug}.${ext}`);
    if (fs.existsSync(file)) return `/provider-icons/${slug}.${ext}`;
  }
  return null;
}
