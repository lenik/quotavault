/** Base sat/light when theme does not override --derived-sat / --derived-light. */
const DERIVED_SAT = 72;
const DERIVED_LIGHT = 94;

export function hashHue(name: string): number {
  let h = 2166136261;
  const s = name.trim().toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 360;
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const light = l / 100;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = light - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * c)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Static hex seed for name-derived colors (theme shifts applied at render). */
export function colorFromName(name: string): string {
  const hue = hashHue(name || 'item');
  return hslToHex(hue, DERIVED_SAT, DERIVED_LIGHT);
}

/** @deprecated use colorFromName */
export const colorFromProviderName = colorFromName;

/**
 * Theme-aware derived tint.
 * Hues orbit `--derived-base-hue` (synced from theme primary in applyTheme).
 * Sat/light from `--derived-sat` / `--derived-light`.
 */
export function derivedNameBg(name: string): string {
  // Keep names distinct (±36°) while tracking the theme's primary hue family.
  const offset = (hashHue(name || 'item') % 72) - 36;
  return `hsl(calc(var(--derived-base-hue, 330deg) + ${offset}deg) var(--derived-sat, ${DERIVED_SAT}%) var(--derived-light, ${DERIVED_LIGHT}%))`;
}

/** @deprecated use derivedNameBg */
export const derivedProviderBg = derivedNameBg;

/** Resolve display background for a name-derived or custom color. */
export function resolveDerivedBg(
  name: string,
  color: string | null | undefined,
  derived?: boolean | null,
): string | undefined {
  if (derived !== false) return derivedNameBg(name);
  if (color) return color;
  return derivedNameBg(name);
}

/** @deprecated use resolveDerivedBg */
export const resolveProviderBg = resolveDerivedBg;

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h: h * 360, s, l };
}

/** Darken light category tints / lighten dark ones for progress-bar fill contrast. */
export function progressFillColor(
  name: string,
  color: string | null | undefined,
  derived?: boolean | null,
): string {
  if (derived !== false) {
    const offset = (hashHue(name || 'item') % 72) - 36;
    return `hsl(calc(var(--derived-base-hue, 330deg) + ${offset}deg) calc(var(--derived-sat, ${DERIVED_SAT}%) * 0.95) calc(100% - var(--derived-light, ${DERIVED_LIGHT}%) * 0.55))`;
  }
  if (color) {
    const rgb = parseHex(color);
    if (rgb) {
      const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);
      const nextL = l > 0.55 ? Math.max(0.28, l * 0.42) : Math.min(0.72, l + 0.38);
      return hslToHex(h, Math.round(s * 100), Math.round(nextL * 100));
    }
    return color;
  }
  return progressFillColor(name, null, true);
}

/** Parse CSS color → hue degrees (0–360), or null. */
export function cssColorToHue(raw: string): number | null {
  const v = raw.trim();
  if (!v) return null;
  const hsl = /^hsla?\(\s*([+-]?[\d.]+)(deg)?/i.exec(v);
  if (hsl) return ((Number(hsl[1]) % 360) + 360) % 360;
  const hex = parseHex(v);
  if (hex) return rgbToHsl(hex.r, hex.g, hex.b).h;
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(v);
  if (rgb) return rgbToHsl(Number(rgb[1]), Number(rgb[2]), Number(rgb[3])).h;
  // oklch / lab — approximate via computed canvas if needed; skip here
  return null;
}
