#!/usr/bin/env node
/**
 * Write brand-colored SVG icons into web/public/provider-icons/.
 * Uses simplified official brand marks (Simple Icons–style paths) where known;
 * otherwise a monogram tile. Prefer PNG downloads when network is available
 * (see download-provider-icons.mjs) — PNG wins over SVG in defaultProviderIconUrl
 * only if listed first; currently SVG is preferred.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../web/public/provider-icons');
fs.mkdirSync(outDir, { recursive: true });

/** Brand SVGs: viewBox 0 0 24 24 monochrome paths scaled into rounded tile */
const BRANDS = {
  openai: {
    bg: '#10A37F',
    fg: '#fff',
    path: 'M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.997 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.774-4.205 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.897a4.5 4.5 0 0 1-6.14-1.593zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z',
  },
  claude: {
    bg: '#D97757',
    fg: '#fff',
    path: 'M4.715 15.904L11.928 0h3.251L8.094 15.904H4.715zm7.75 0L19.678 0h3.252l-7.214 15.904h-3.251zm-6.864 3.194h16.398v4.334H5.601v-4.334z',
  },
  cursor: {
    bg: '#000000',
    fg: '#fff',
    path: 'M11.925 24l-4.784-12.04L24 12.04 11.925 24zM0 12.04L11.925 0v24L0 12.04z',
  },
  figma: {
    bg: '#1E1E1E',
    paths: [
      { d: 'M5.5 0h4.5a4.5 4.5 0 0 1 0 9H5.5V0z', fill: '#F24E1E' },
      { d: 'M14 0h4.5a4.5 4.5 0 1 1 0 9H14V0z', fill: '#FF7262' },
      { d: 'M5.5 9H10a4.5 4.5 0 1 1 0 9H5.5V9z', fill: '#A259FF' },
      { d: 'M5.5 18a4.5 4.5 0 1 0 4.5-4.5H5.5V18z', fill: '#0ACF83' },
      { d: 'M14 9a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z', fill: '#1ABCFE' },
    ],
  },
  gemini: {
    bg: '#1a73e8',
    fg: '#fff',
    path: 'M12 0C8.5 6.5 6.5 8.5 0 12c6.5 3.5 8.5 5.5 12 12 3.5-6.5 5.5-8.5 12-12C17.5 8.5 15.5 6.5 12 0z',
  },
  deepseek: {
    bg: '#4D6BFE',
    fg: '#fff',
    letter: 'D',
  },
  kimi: {
    bg: '#1a1a1a',
    fg: '#fff',
    letter: 'K',
  },
  qwen: {
    bg: '#615CED',
    fg: '#fff',
    letter: 'Q',
  },
  zhipu: {
    bg: '#0F62FE',
    fg: '#fff',
    letter: 'Z',
  },
  doubao: {
    bg: '#3B82F6',
    fg: '#fff',
    letter: '豆',
  },
  ernie: {
    bg: '#2932E1',
    fg: '#fff',
    letter: '文',
  },
  bailian: {
    bg: '#FF6A00',
    fg: '#fff',
    letter: '炼',
  },
  ollama: {
    bg: '#fff',
    fg: '#000',
    stroke: '#e5e5e5',
    path: 'M12 2c-3.5 0-6 2.2-6 6.5 0 2.8 1.2 4.5 2.5 6.2.4.5.7 1 .7 1.5V18h6.6v-1.8c0-.5.3-1 .7-1.5C17.8 12.5 19 10.8 19 8.5 19 4.2 16.5 2 12 2zm-2.5 18.5h5v1.5h-5v-1.5z',
  },
  aws: {
    bg: '#232F3E',
    fg: '#FF9900',
    path: 'M6.763 10.036c0 .233.025.43.074.59.057.163.135.303.241.434l.023.026-1.12 1.12-.07-.047a2.85 2.85 0 0 1-.78-.87 2.36 2.36 0 0 1-.284-1.253c0-.56.146-1.047.435-1.46.29-.414.75-.74 1.38-.98l.07-.026.98.98-.056.032c-.35.168-.59.37-.72.61-.13.244-.193.52-.193.844zm2.274 3.354a4.26 4.26 0 0 1-1.64-.32 3.89 3.89 0 0 1-1.38-.93l.98-.98c.17.14.37.26.59.35.23.09.48.14.75.14.33 0 .57-.07.74-.2.17-.13.25-.31.25-.54 0-.15-.04-.28-.12-.38-.08-.1-.24-.2-.48-.3l-.68-.27c-.58-.23-1-.55-1.26-.95-.26-.4-.39-.86-.39-1.38 0-.42.1-.8.29-1.13.2-.33.47-.6.81-.8.35-.2.75-.3 1.21-.3.38 0 .74.06 1.07.19.33.12.62.3.87.52l-.87 1c-.14-.12-.31-.21-.5-.28-.19-.07-.39-.1-.59-.1-.28 0-.5.07-.65.2-.15.14-.23.32-.23.54 0 .16.05.3.14.41.1.12.28.23.55.34l.68.27c.62.24 1.07.57 1.33.98.27.41.4.9.4 1.47 0 .45-.1.85-.3 1.2-.2.35-.49.63-.86.84-.37.21-.81.31-1.31.31zM13.4 13.3l-1.2-3.55h1.35l.72 2.4.72-2.4h1.3L15.1 13.3h-1.7zm4.1 0v-3.55h1.25v3.55H17.5zM3.2 18.1c2.4 1.76 5.5 2.7 8.8 2.7 3.3 0 6.4-.94 8.8-2.7l.6.8C18.7 20.8 15.4 21.9 12 21.9c-3.4 0-6.7-1.1-9.4-3z',
  },
  gcp: {
    bg: '#fff',
    stroke: '#e5e5e5',
    paths: [
      { d: 'M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z', fill: '#4285F4' },
      { d: 'M12 2v18l-8-4.5v-9L12 2z', fill: '#EA4335' },
      { d: 'M12 11.5L20 6.5v9L12 20v-8.5z', fill: '#FBBC04' },
      { d: 'M12 11.5L4 6.5v9L12 20v-8.5z', fill: '#34A853' },
    ],
  },
  siliconflow: {
    bg: '#6366F1',
    fg: '#fff',
    letter: 'S',
  },
  minimax: {
    bg: '#111',
    fg: '#fff',
    letter: 'M',
  },
  hunyuan: {
    bg: '#0052D9',
    fg: '#fff',
    letter: '混',
  },
  spark: {
    bg: '#1E88E5',
    fg: '#fff',
    letter: '星',
  },
  fotor: {
    bg: '#00C2FF',
    fg: '#fff',
    letter: 'F',
  },
  leonardo: {
    bg: '#E91E8C',
    fg: '#fff',
    letter: 'L',
  },
  custom: {
    bg: '#64748b',
    fg: '#fff',
    letter: 'C',
  },
  other: {
    bg: '#94a3b8',
    fg: '#fff',
    letter: '?',
  },
};

function wrapTile(inner, bg, stroke) {
  const border = stroke
    ? `<rect width="128" height="128" rx="28" fill="${bg}" stroke="${stroke}" stroke-width="4"/>`
    : `<rect width="128" height="128" rx="28" fill="${bg}"/>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  ${border}
  ${inner}
</svg>
`;
}

function iconSvg(def) {
  if (def.paths) {
    const g = def.paths
      .map((p) => `<path d="${p.d}" fill="${p.fill}"/>`)
      .join('\n    ');
    return wrapTile(
      `<g transform="translate(16,16) scale(4)">${g}</g>`,
      def.bg,
      def.stroke,
    );
  }
  if (def.path) {
    return wrapTile(
      `<g transform="translate(20,20) scale(3.66)" fill="${def.fg}"><path d="${def.path}"/></g>`,
      def.bg,
      def.stroke,
    );
  }
  const size = (def.letter || '?').length > 1 ? 48 : 64;
  return wrapTile(
    `<text x="64" y="64" text-anchor="middle" dominant-baseline="central"
    font-family="system-ui,-apple-system,'Segoe UI',sans-serif"
    font-size="${size}" font-weight="700" fill="${def.fg}">${def.letter}</text>`,
    def.bg,
    def.stroke,
  );
}

let n = 0;
for (const [slug, def] of Object.entries(BRANDS)) {
  const dest = path.join(outDir, `${slug}.svg`);
  fs.writeFileSync(dest, iconSvg(def));
  n++;
}
console.log(`Wrote ${n} provider icons → ${outDir}`);
