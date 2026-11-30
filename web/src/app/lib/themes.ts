/** Auto-generated from Future theme catalog — lights first, then darks per group. */
import { cssColorToHue } from './colorFromName';

export type ThemeGroup = 'minor' | 'vibe' | 'country';
export type ThemeTone = 'light' | 'dark';
export type ThemeOption = { id: string; label: string; group: ThemeGroup; tone: ThemeTone };
export const DEFAULT_THEME = 'light-moe-girl';
export const THEME_OPTIONS: ThemeOption[] = [
  { id: 'innocent', label: 'Innocent', group: 'minor', tone: 'light' },
  { id: 'light-femboy', label: 'Light Femboy', group: 'minor', tone: 'light' },
  { id: 'light-gal', label: 'Light Gal', group: 'minor', tone: 'light' },
  { id: 'light-gym-bro', label: 'Light Gym Bro', group: 'minor', tone: 'light' },
  { id: 'light-lady', label: 'Light Lady', group: 'minor', tone: 'light' },
  { id: 'light-lesbian', label: 'Light Lesbian', group: 'minor', tone: 'light' },
  { id: 'light-lgbtq', label: 'Light LGBTQ', group: 'minor', tone: 'light' },
  { id: 'light-maiden', label: 'Light Maiden', group: 'minor', tone: 'light' },
  { id: 'light-moe-girl', label: 'Light Moe Girl', group: 'minor', tone: 'light' },
  { id: 'light-tomboy', label: 'Light Tomboy', group: 'minor', tone: 'light' },
  { id: 'dark-femboy', label: 'Dark Femboy', group: 'minor', tone: 'dark' },
  { id: 'dark-gal', label: 'Dark Gal', group: 'minor', tone: 'dark' },
  { id: 'dark-gym-bro', label: 'Dark Gym Bro', group: 'minor', tone: 'dark' },
  { id: 'dark-innocent', label: 'Dark Innocent', group: 'minor', tone: 'dark' },
  { id: 'dark-lady', label: 'Dark Lady', group: 'minor', tone: 'dark' },
  { id: 'dark-lesbian', label: 'Dark Lesbian', group: 'minor', tone: 'dark' },
  { id: 'dark-lgbtq', label: 'Dark LGBTQ', group: 'minor', tone: 'dark' },
  { id: 'dark-maiden', label: 'Dark Maiden', group: 'minor', tone: 'dark' },
  { id: 'dark-moe-girl', label: 'Dark Moe Girl', group: 'minor', tone: 'dark' },
  { id: 'dark-tomboy', label: 'Dark Tomboy', group: 'minor', tone: 'dark' },
  { id: 'light-april', label: 'Light April', group: 'vibe', tone: 'light' },
  { id: 'light-aroma', label: 'Light Aroma', group: 'vibe', tone: 'light' },
  { id: 'light-august', label: 'Light August', group: 'vibe', tone: 'light' },
  { id: 'light-december', label: 'Light December', group: 'vibe', tone: 'light' },
  { id: 'light-february', label: 'Light February', group: 'vibe', tone: 'light' },
  { id: 'light-thrones', label: 'Light Game of Thrones', group: 'vibe', tone: 'light' },
  { id: 'light-january', label: 'Light January', group: 'vibe', tone: 'light' },
  { id: 'light-july', label: 'Light July', group: 'vibe', tone: 'light' },
  { id: 'light-june', label: 'Light June', group: 'vibe', tone: 'light' },
  { id: 'light-liaozhai', label: 'Light Liaozhai', group: 'vibe', tone: 'light' },
  { id: 'light-march', label: 'Light March', group: 'vibe', tone: 'light' },
  { id: 'light-may', label: 'Light May', group: 'vibe', tone: 'light' },
  { id: 'light-morandi', label: 'Light Morandi', group: 'vibe', tone: 'light' },
  { id: 'light-november', label: 'Light November', group: 'vibe', tone: 'light' },
  { id: 'light-october', label: 'Light October', group: 'vibe', tone: 'light' },
  { id: 'light-only-yesterday', label: 'Light Only Yesterday', group: 'vibe', tone: 'light' },
  { id: 'light-september', label: 'Light September', group: 'vibe', tone: 'light' },
  { id: 'light-x-files', label: 'Light X-Files', group: 'vibe', tone: 'light' },
  { id: 'dark-april', label: 'Dark April', group: 'vibe', tone: 'dark' },
  { id: 'dark-aroma', label: 'Dark Aroma', group: 'vibe', tone: 'dark' },
  { id: 'dark-august', label: 'Dark August', group: 'vibe', tone: 'dark' },
  { id: 'dark-december', label: 'Dark December', group: 'vibe', tone: 'dark' },
  { id: 'dark-february', label: 'Dark February', group: 'vibe', tone: 'dark' },
  { id: 'dark-thrones', label: 'Dark Game of Thrones', group: 'vibe', tone: 'dark' },
  { id: 'dark-january', label: 'Dark January', group: 'vibe', tone: 'dark' },
  { id: 'dark-july', label: 'Dark July', group: 'vibe', tone: 'dark' },
  { id: 'dark-june', label: 'Dark June', group: 'vibe', tone: 'dark' },
  { id: 'dark-liaozhai', label: 'Dark Liaozhai', group: 'vibe', tone: 'dark' },
  { id: 'dark-march', label: 'Dark March', group: 'vibe', tone: 'dark' },
  { id: 'dark-may', label: 'Dark May', group: 'vibe', tone: 'dark' },
  { id: 'dark-morandi', label: 'Dark Morandi', group: 'vibe', tone: 'dark' },
  { id: 'dark-november', label: 'Dark November', group: 'vibe', tone: 'dark' },
  { id: 'dark-october', label: 'Dark October', group: 'vibe', tone: 'dark' },
  { id: 'dark-only-yesterday', label: 'Dark Only Yesterday', group: 'vibe', tone: 'dark' },
  { id: 'dark-september', label: 'Dark September', group: 'vibe', tone: 'dark' },
  { id: 'dark-x-files', label: 'Dark X-Files', group: 'vibe', tone: 'dark' },
  { id: 'matrix-ii', label: 'Matrix II', group: 'vibe', tone: 'dark' },
  { id: 'ms-dos', label: 'MS-DOS', group: 'vibe', tone: 'dark' },
  { id: 'country-arab', label: 'Country: Arab', group: 'country', tone: 'light' },
  { id: 'country-bengal', label: 'Country: Bengal', group: 'country', tone: 'light' },
  { id: 'country-brasil', label: 'Country: Brasil', group: 'country', tone: 'light' },
  { id: 'country-bulgaria', label: 'Country: Bulgaria', group: 'country', tone: 'light' },
  { id: 'country-canada', label: 'Country: Canada', group: 'country', tone: 'light' },
  { id: 'country-china', label: 'Country: China', group: 'country', tone: 'light' },
  { id: 'country-czech', label: 'Country: Czech', group: 'country', tone: 'light' },
  { id: 'country-denmark', label: 'Country: Denmark', group: 'country', tone: 'light' },
  { id: 'country-finland', label: 'Country: Finland', group: 'country', tone: 'light' },
  { id: 'country-france', label: 'Country: France', group: 'country', tone: 'light' },
  { id: 'country-german', label: 'Country: German', group: 'country', tone: 'light' },
  { id: 'country-greece', label: 'Country: Greece', group: 'country', tone: 'light' },
  { id: 'country-hebrew', label: 'Country: Hebrew', group: 'country', tone: 'light' },
  { id: 'country-hungary', label: 'Country: Hungary', group: 'country', tone: 'light' },
  { id: 'country-india', label: 'Country: India', group: 'country', tone: 'light' },
  { id: 'country-indonesia', label: 'Country: Indonesia', group: 'country', tone: 'light' },
  { id: 'country-italy', label: 'Country: Italy', group: 'country', tone: 'light' },
  { id: 'country-japan', label: 'Country: Japan', group: 'country', tone: 'light' },
  { id: 'country-kazakhstan', label: 'Country: Kazakhstan', group: 'country', tone: 'light' },
  { id: 'country-korea', label: 'Country: Korea', group: 'country', tone: 'light' },
  { id: 'country-marathi', label: 'Country: Marathi', group: 'country', tone: 'light' },
  { id: 'country-mexico', label: 'Country: Mexico', group: 'country', tone: 'light' },
  { id: 'country-netherlands', label: 'Country: Netherlands', group: 'country', tone: 'light' },
  { id: 'country-norway', label: 'Country: Norway', group: 'country', tone: 'light' },
  { id: 'country-philippines', label: 'Country: Philippines', group: 'country', tone: 'light' },
  { id: 'country-poland', label: 'Country: Poland', group: 'country', tone: 'light' },
  { id: 'country-romania', label: 'Country: Romania', group: 'country', tone: 'light' },
  { id: 'country-russia', label: 'Country: Russia', group: 'country', tone: 'light' },
  { id: 'country-swahili', label: 'Country: Swahili', group: 'country', tone: 'light' },
  { id: 'country-sweden', label: 'Country: Sweden', group: 'country', tone: 'light' },
  { id: 'country-taiwan', label: 'Country: Taiwan', group: 'country', tone: 'light' },
  { id: 'country-tamil', label: 'Country: Tamil', group: 'country', tone: 'light' },
  { id: 'country-telugu', label: 'Country: Telugu', group: 'country', tone: 'light' },
  { id: 'country-thai', label: 'Country: Thai', group: 'country', tone: 'light' },
  { id: 'country-turkey', label: 'Country: Turkey', group: 'country', tone: 'light' },
  { id: 'country-uk', label: 'Country: UK', group: 'country', tone: 'light' },
  { id: 'country-ukraine', label: 'Country: Ukraine', group: 'country', tone: 'light' },
  { id: 'country-usa', label: 'Country: USA', group: 'country', tone: 'light' },
  { id: 'country-viet', label: 'Country: Viet', group: 'country', tone: 'light' },
  { id: 'dark-country-arab', label: 'Country: Arab (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-bengal', label: 'Country: Bengal (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-brasil', label: 'Country: Brasil (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-bulgaria', label: 'Country: Bulgaria (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-canada', label: 'Country: Canada (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-china', label: 'Country: China (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-czech', label: 'Country: Czech (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-denmark', label: 'Country: Denmark (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-finland', label: 'Country: Finland (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-france', label: 'Country: France (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-german', label: 'Country: German (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-greece', label: 'Country: Greece (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-hebrew', label: 'Country: Hebrew (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-hungary', label: 'Country: Hungary (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-india', label: 'Country: India (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-indonesia', label: 'Country: Indonesia (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-italy', label: 'Country: Italy (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-japan', label: 'Country: Japan (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-kazakhstan', label: 'Country: Kazakhstan (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-korea', label: 'Country: Korea (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-marathi', label: 'Country: Marathi (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-mexico', label: 'Country: Mexico (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-netherlands', label: 'Country: Netherlands (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-norway', label: 'Country: Norway (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-philippines', label: 'Country: Philippines (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-poland', label: 'Country: Poland (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-romania', label: 'Country: Romania (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-russia', label: 'Country: Russia (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-swahili', label: 'Country: Swahili (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-sweden', label: 'Country: Sweden (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-taiwan', label: 'Country: Taiwan (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-tamil', label: 'Country: Tamil (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-telugu', label: 'Country: Telugu (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-thai', label: 'Country: Thai (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-turkey', label: 'Country: Turkey (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-uk', label: 'Country: UK (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-ukraine', label: 'Country: Ukraine (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-usa', label: 'Country: USA (Dark)', group: 'country', tone: 'dark' },
  { id: 'dark-country-viet', label: 'Country: Viet (Dark)', group: 'country', tone: 'dark' },
];

export const THEME_GROUPS: { id: ThemeGroup; label: string; labelZh: string }[] = [
  { id: 'minor', label: 'Minor', labelZh: 'Minor' },
  { id: 'vibe', label: 'Vibe', labelZh: 'Vibe' },
  { id: 'country', label: 'Country', labelZh: 'Country' },
];

/** Keep name-derived pastels in the active theme's primary hue family. */
function syncDerivedPalette(root: HTMLElement, dark: boolean) {
  const primary = getComputedStyle(root).getPropertyValue('--primary').trim();
  const hue = cssColorToHue(primary);
  if (hue != null) {
    root.style.setProperty('--derived-base-hue', `${Math.round(hue)}deg`);
  } else {
    root.style.removeProperty('--derived-base-hue');
  }
  if (dark) {
    root.style.setProperty('--derived-sat', '32%');
    root.style.setProperty('--derived-light', '22%');
  } else {
    root.style.setProperty('--derived-sat', '72%');
    root.style.setProperty('--derived-light', '94%');
  }
  window.dispatchEvent(new CustomEvent('qv:theme'));
}

export function applyTheme(themeId: string) {
  const root = document.documentElement;
  root.setAttribute('data-theme', themeId);
  const opt = THEME_OPTIONS.find((t) => t.id === themeId);
  const dark = opt?.tone === 'dark' || themeId.startsWith('dark-');
  root.classList.toggle('dark', Boolean(dark));
  // Wait a frame so [data-theme] CSS vars (incl. --primary) are applied first.
  requestAnimationFrame(() => syncDerivedPalette(root, Boolean(dark)));
}

export function themeLabel(themeId: string, _locale?: string): string {
  return THEME_OPTIONS.find((t) => t.id === themeId)?.label ?? themeId;
}

export function themesByGroup(): Record<ThemeGroup, ThemeOption[]> {
  const out: Record<ThemeGroup, ThemeOption[]> = { minor: [], vibe: [], country: [] };
  for (const t of THEME_OPTIONS) out[t.group].push(t);
  return out;
}
