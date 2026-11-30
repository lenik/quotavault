import { useLayoutEffect, useRef, useState } from 'react';
import { Link2, Unlink2 } from 'lucide-react';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { resolveDerivedBg } from '../lib/colorFromName';
import { cn } from '../lib/cn';

function rgbStringToHex(rgb: string): string | null {
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(rgb);
  if (!m) return null;
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${hex(Number(m[1]))}${hex(Number(m[2]))}${hex(Number(m[3]))}`;
}

/** Single color control: swatch + picker, with linked/unlinked badge for derived vs override. */
export function ColorDerivedSwatch({
  locale,
  name,
  color,
  colorDerived,
  onPick,
  onUseDerived,
  className,
  size = 28,
}: {
  locale: Locale;
  name: string;
  color?: string | null;
  colorDerived?: boolean | null;
  onPick: (hex: string) => void;
  onUseDerived: () => void;
  className?: string;
  size?: number;
}) {
  const derived = colorDerived !== false;
  const display = resolveDerivedBg(name, color, colorDerived) || color || '#cccccc';
  const swatchRef = useRef<HTMLSpanElement>(null);
  const [pickerValue, setPickerValue] = useState('#cccccc');
  const [themeTick, setThemeTick] = useState(0);

  useLayoutEffect(() => {
    const onTheme = () => setThemeTick((n) => n + 1);
    window.addEventListener('qv:theme', onTheme);
    return () => window.removeEventListener('qv:theme', onTheme);
  }, []);

  // Keep native color input in sync with the painted swatch (theme-shifted derived HSL → hex).
  useLayoutEffect(() => {
    const el = swatchRef.current;
    if (!el) return;
    const sync = () => {
      const painted = rgbStringToHex(getComputedStyle(el).backgroundColor);
      if (painted) {
        setPickerValue(painted);
        return;
      }
      if (color && /^#[0-9a-fA-F]{6}$/.test(color)) setPickerValue(color);
    };
    sync();
    const id = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(id);
  }, [name, color, colorDerived, display, themeTick]);

  return (
    <div
      className={cn('relative shrink-0', className)}
      style={{ width: size, height: size }}
      title={derived ? t(locale, 'colorDerived') : t(locale, 'colorOverride')}
    >
      <span
        ref={swatchRef}
        className="absolute inset-0 rounded-md border border-border"
        style={{ background: display }}
      />
      <input
        type="color"
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        value={pickerValue}
        onChange={(e) => onPick(e.target.value)}
        aria-label={t(locale, 'color')}
      />
      <button
        type="button"
        className={cn(
          'absolute -right-1.5 -top-1.5 z-[1] flex h-3.5 w-3.5 items-center justify-center rounded-full',
          'border border-border bg-card text-muted-foreground shadow-sm',
          'hover:text-foreground',
          !derived && 'text-amber-600',
        )}
        title={derived ? t(locale, 'colorDerived') : t(locale, 'useDerivedColor')}
        onClick={(e) => {
          e.stopPropagation();
          if (!derived) onUseDerived();
        }}
      >
        {derived ? (
          <Link2 className="h-2.5 w-2.5" strokeWidth={2.5} />
        ) : (
          <Unlink2 className="h-2.5 w-2.5" strokeWidth={2.5} />
        )}
      </button>
    </div>
  );
}
