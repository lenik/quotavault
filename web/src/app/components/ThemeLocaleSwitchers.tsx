import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Languages, Palette } from 'lucide-react';
import {
  THEME_GROUPS,
  applyTheme,
  themesByGroup,
  themeLabel,
  type ThemeGroup,
} from '../lib/themes';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';

export function ThemeLocaleSwitchers({
  locale,
  themeId,
  onLocale,
  onTheme,
  className,
}: {
  locale: Locale;
  themeId: string;
  onLocale: (locale: Locale) => void;
  onTheme: (themeId: string) => void;
  className?: string;
}) {
  const grouped = themesByGroup();
  /** Keep committed theme in a ref so menu close doesn't re-apply a stale prop. */
  const committedThemeRef = useRef(themeId);
  committedThemeRef.current = themeId;

  function commitTheme(id: string) {
    committedThemeRef.current = id;
    applyTheme(id);
    onTheme(id);
  }

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <IconMenu label={t(locale, 'switchLocale')} icon={<Languages className="h-4 w-4" />}>
        {(['en-US', 'zh-CN'] as const).map((l) => (
          <button
            key={l}
            type="button"
            className={cn(
              'block w-full rounded-lg px-3 py-1.5 text-left text-sm hover:bg-muted',
              locale === l && 'bg-muted font-medium',
            )}
            onClick={() => onLocale(l)}
          >
            {l === 'zh-CN' ? '中文' : 'English'}
          </button>
        ))}
      </IconMenu>
      <IconMenu
        label={t(locale, 'switchTheme')}
        icon={<Palette className="h-4 w-4" />}
        wide
        onClose={() => applyTheme(committedThemeRef.current)}
      >
        <div className="max-h-[min(24rem,70vh)] overflow-y-auto panel-scroll p-1">
          {THEME_GROUPS.map((g) => (
            <ThemeGroupBlock
              key={g.id}
              title={locale === 'zh-CN' ? g.labelZh : g.label}
              group={g.id}
              items={grouped[g.id]}
              themeId={themeId}
              committedThemeRef={committedThemeRef}
              onTheme={commitTheme}
            />
          ))}
        </div>
      </IconMenu>
    </div>
  );
}

function ThemeGroupBlock({
  title,
  group,
  items,
  themeId,
  committedThemeRef,
  onTheme,
}: {
  title: string;
  group: ThemeGroup;
  items: { id: string; label: string; tone: string }[];
  themeId: string;
  committedThemeRef: React.MutableRefObject<string>;
  onTheme: (id: string) => void;
}) {
  const lights = items.filter((i) => i.tone === 'light');
  const darks = items.filter((i) => i.tone === 'dark');
  return (
    <div className="mb-2">
      <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      {[lights, darks].map((list, idx) =>
        list.length === 0 ? null : (
          <div key={`${group}-${idx}`} className="mb-1">
            {idx === 1 && (
              <p className="px-2 pb-0.5 text-[10px] text-muted-foreground/80">Dark</p>
            )}
            {list.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={cn(
                  'block w-full rounded-lg px-3 py-1 text-left text-sm hover:bg-muted',
                  themeId === opt.id && 'bg-muted font-medium',
                )}
                onMouseEnter={() => applyTheme(opt.id)}
                onMouseLeave={() => applyTheme(committedThemeRef.current)}
                onFocus={() => applyTheme(opt.id)}
                onBlur={() => applyTheme(committedThemeRef.current)}
                onClick={() => onTheme(opt.id)}
              >
                {themeLabel(opt.id)}
              </button>
            ))}
          </div>
        ),
      )}
    </div>
  );
}

function IconMenu({
  label,
  icon,
  children,
  wide,
  onClose,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    top: number | null;
    bottom: number | null;
    left: number;
    maxHeight: number;
  } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  function close() {
    setOpen(false);
    onCloseRef.current?.();
  }

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const width = wide ? 224 : 144;
    const pad = 8;
    const spaceAbove = rect.top - pad;
    const spaceBelow = window.innerHeight - rect.bottom - pad;
    const preferUp = spaceAbove >= spaceBelow || spaceBelow < 160;
    const maxHeight = Math.max(120, Math.min(320, preferUp ? spaceAbove : spaceBelow));
    let left = rect.left;
    if (left + width > window.innerWidth - pad) left = window.innerWidth - width - pad;
    if (left < pad) left = pad;
    // Anchor to the trigger edge so short menus stay next to the cursor
    // (avoid placing top at maxHeight above the button when opening upward).
    setPos({
      top: preferUp ? null : rect.bottom + pad,
      bottom: preferUp ? window.innerHeight - rect.top + pad : null,
      left,
      maxHeight,
    });
  }, [open, wide]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        title={label}
        aria-label={label}
        aria-expanded={open}
        onClick={() => {
          if (open) close();
          else setOpen(true);
        }}
        className={cn(
          'inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition',
          'hover:bg-muted hover:text-foreground',
          open && 'bg-muted text-foreground',
        )}
      >
        {icon}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            className={cn(
              'fixed z-[200] rounded-xl border border-border bg-popover p-1 shadow-xl',
              wide ? 'w-56' : 'w-36',
            )}
            style={{
              top: pos.top ?? undefined,
              bottom: pos.bottom ?? undefined,
              left: pos.left,
              maxHeight: pos.maxHeight,
            }}
            onClick={() => close()}
          >
            <div className="h-full overflow-y-auto" style={{ maxHeight: pos.maxHeight - 8 }}>
              {children}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
