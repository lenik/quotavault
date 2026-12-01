import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { faIconClass, normalizeDivIcon } from '../lib/divTasks';
import { filterFaIcons } from '../lib/faIcons';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';

export function FaIconPickerDialog({
  locale,
  value,
  onPick,
  onClose,
}: {
  locale: Locale;
  value?: string | null;
  onPick: (icon: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const current = normalizeDivIcon(value);
  const icons = useMemo(() => filterFaIcons(query, 160), [query]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-black/40"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-xl sm:rounded-xl">
        <header className="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <h2 className="min-w-0 flex-1 text-sm font-semibold">{t(locale, 'pickFaIcon')}</h2>
          <button
            type="button"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="border-b border-border px-3 py-2">
          <label className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-2 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              placeholder={t(locale, 'searchFaIcon')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <p className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>{t(locale, 'selectedFaIcon')}:</span>
            <i className={cn(faIconClass(current), 'text-sm text-foreground')} aria-hidden />
            <span className="font-mono">{current}</span>
          </p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 panel-scroll">
          <div className="grid grid-cols-6 gap-1 sm:grid-cols-8">
            {icons.map((name) => {
              const active = name === current;
              return (
                <button
                  key={name}
                  type="button"
                  title={name}
                  onClick={() => {
                    onPick(name);
                    onClose();
                  }}
                  className={cn(
                    'flex aspect-square items-center justify-center rounded-lg text-base transition',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-foreground/80 hover:bg-muted hover:text-foreground',
                  )}
                >
                  <i className={faIconClass(name)} aria-hidden />
                </button>
              );
            })}
          </div>
          {icons.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t(locale, 'noFaIcon')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
