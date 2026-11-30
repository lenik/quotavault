#!/usr/bin/env node
/**
 * Download official-ish provider logos into web/public/provider-icons/.
 * Prefers @lobehub/icons-static-png via npmmirror; falls back to DuckDuckGo favicons.
 * Doubao keeps the consumer avatar (short-hair girl) from ByteDance CDN when available.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../web/public/provider-icons');
fs.mkdirSync(outDir, { recursive: true });

const LOBE_BASE =
  'https://registry.npmmirror.com/@lobehub/icons-static-png/1.64.0/files';

/** slug → lobehub icon basenames (tried in order, light then dark) */
const LOBE = {
  qwen: ['qwen'],
  ernie: ['wenxin'],
  deepseek: ['deepseek'],
  kimi: ['kimi'],
  zhipu: ['zhipu', 'chatglm'],
  minimax: ['minimax'],
  spark: ['spark'],
  bailian: ['bailian', 'alibabacloud'],
  hunyuan: ['hunyuan', 'yuanbao', 'tencent'],
  siliconflow: ['siliconcloud'],
  openai: ['openai'],
  claude: ['claude'],
  gemini: ['gemini'],
  ollama: ['ollama'],
  cursor: ['cursor'],
  figma: ['figma'],
};

/** slug → domain for favicon fallback */
const FAVICON = {
  cursor: 'cursor.com',
  figma: 'figma.com',
  claude: 'anthropic.com',
  openai: 'openai.com',
  gemini: 'gemini.google.com',
  fotor: 'fotor.com',
  leonardo: 'leonardo.ai',
  ollama: 'ollama.com',
  bailian: 'bailian.console.aliyun.com',
  deepseek: 'deepseek.com',
  kimi: 'kimi.moonshot.cn',
  qwen: 'chat.qwen.ai',
  zhipu: 'chatglm.cn',
  doubao: 'doubao.com',
  ernie: 'ernie.baidu.com',
  siliconflow: 'siliconflow.cn',
  minimax: 'minimaxi.com',
  hunyuan: 'yuanbao.tencent.com',
  spark: 'xinghuo.xfyun.cn',
  aws: 'aws.amazon.com',
  gcp: 'cloud.google.com',
};

const DOUBAO_AVATARS = [
  'https://lf-flow-web-cdn.doubao.com/obj/flow-doubao/favicon/new-doubao/180x180.png',
  'https://lf-flow-web-cdn.doubao.com/obj/flow-doubao/doubao/chat/favicon-doubao.png',
];

async function fetchBuf(url) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'QuotaVaultIconBot/1.0' },
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 200) return null;
    const head = buf.subarray(0, 32).toString('utf8').toLowerCase();
    if (head.includes('<!doctype') || head.includes('<html')) return null;
    return buf;
  } catch {
    return null;
  }
}

async function fetchLobe(slug) {
  const names = LOBE[slug];
  if (!names) return null;
  for (const name of names) {
    for (const tone of ['light', 'dark']) {
      const buf = await fetchBuf(`${LOBE_BASE}/${tone}/${name}.png`);
      if (buf) return buf;
    }
  }
  return null;
}

async function fetchFavicon(domain) {
  const urls = [
    `https://icons.duckduckgo.com/ip3/${domain}.ico`,
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
  ];
  for (const url of urls) {
    const buf = await fetchBuf(url);
    if (buf) return buf;
  }
  return null;
}

const results = [];

// Doubao: short-hair girl avatar (consumer brand)
{
  const dest = path.join(outDir, 'doubao.png');
  let ok = false;
  for (const url of DOUBAO_AVATARS) {
    const buf = await fetchBuf(url);
    if (buf) {
      fs.writeFileSync(dest, buf);
      results.push(`doubao: avatar (${buf.length}b)`);
      ok = true;
      break;
    }
  }
  if (!ok) results.push('doubao: FAIL avatar');
}

for (const slug of new Set([...Object.keys(LOBE), ...Object.keys(FAVICON)])) {
  if (slug === 'doubao') continue;
  const dest = path.join(outDir, `${slug}.png`);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 2000) {
    results.push(`${slug}: cached`);
    continue;
  }
  let buf = await fetchLobe(slug);
  let src = 'lobe';
  if (!buf && FAVICON[slug]) {
    buf = await fetchFavicon(FAVICON[slug]);
    src = 'favicon';
  }
  if (buf) {
    fs.writeFileSync(dest, buf);
    results.push(`${slug}: ${src} (${buf.length}b)`);
  } else {
    results.push(`${slug}: FAIL`);
  }
}

console.log(results.join('\n'));
console.log(`→ ${outDir}`);
