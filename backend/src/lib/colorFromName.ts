/** Fixed sat/light matching pastel derived backgrounds. */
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

/** Name → hex seed. Theme shifts applied on the client when colorDerived. */
export function colorFromName(name: string): string {
  const hue = hashHue(name || 'item');
  return hslToHex(hue, DERIVED_SAT, DERIVED_LIGHT);
}

/** @deprecated use colorFromName */
export const colorFromProviderName = colorFromName;
