import { useEffect, useState } from 'react';
import { Calendar, CalendarClock, Layers, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type UsageItem } from '../lib/api';
import { divDoneSlots, faIconClass } from '../lib/divTasks';
import {
  normalizeQuotaDefs,
  quotaKey,
  visibleUsageQuotaSlots,
} from '../lib/quotas';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';
import { useRowContextMenu, type ContextMenuItem } from './RowContextMenu';

type UsageEvent = {
  id: string;
  yearMonth: string;
  mode: string;
  amount: number;
  usedBefore: number | null;
  usedAfter: number;
  note: string | null;
  createdAt: string;
};

export function UsageDetailPane({
  row,
  locale,
  yearMonth,
  refreshKey = 0,
  onClose,
  onChanged,
}: {
  row: UsageItem;
  locale: Locale;
  yearMonth: string;
  refreshKey?: number;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [events, setEvents] = useState<UsageEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const a = row.account;
  const defs = normalizeQuotaDefs(row.quotaDefs);
  const slots = visibleUsageQuotaSlots({
    capacity: row.capacity,
    quotas: row.quotas,
  });

  async function reloadEvents() {
    setLoading(true);
    try {
      const res = await api<{ events: UsageEvent[] }>(
        `/api/usage/events?accountId=${encodeURIComponent(a.id)}&yearMonth=${encodeURIComponent(yearMonth)}`,
      );
      setEvents(res.events || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reloadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id, yearMonth, locale, row.used, row.id, refreshKey]);

  async function clearLog() {
    if (!confirm(t(locale, 'clearChangeLogConfirm'))) return;
    try {
      await api(
        `/api/usage/events?accountId=${encodeURIComponent(a.id)}&yearMonth=${encodeURIComponent(yearMonth)}`,
        { method: 'DELETE' },
      );
      setEvents([]);
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    }
  }

  async function restoreEvent(ev: UsageEvent) {
    try {
      await api('/api/usage/events/restore', {
        method: 'POST',
        json: { accountId: a.id, eventId: ev.id },
      });
      toast.success(t(locale, 'restoredFromLog'));
      onChanged?.();
      await reloadEvents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    }
  }

  return (
    <aside
      data-usage-detail=""
      className="flex w-full shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm lg:w-[min(22rem,38vw)]"
    >
      <header className="flex items-start gap-2 border-b border-border px-3 py-2.5">
        <img
          src={a.avatarIconUrl || a.avatarUrl || a.gravatarUrl || ''}
          alt=""
          className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-border/60"
          referrerPolicy="no-referrer"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{a.alias}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {[a.provider, a.category].filter(Boolean).join(' · ') || '—'}
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={onClose}
          aria-label={t(locale, 'close')}
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="panel-scroll min-h-0 flex-1 space-y-3 px-3 py-3 text-xs">
        <section className="space-y-1.5">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t(locale, 'usageDetails')}
          </h3>
          <p className="font-mono tabular-nums">
            <span className="font-semibold">{row.used}</span>
            <span className="text-muted-foreground"> / {row.quotaTotal}</span>
            <span className="ml-2 text-muted-foreground">({row.usedPct}%)</span>
          </p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
            {a.startYearMonth ? (
              <span className="inline-flex items-center gap-1" title={t(locale, 'startYearMonth')}>
                <Calendar className="h-3 w-3" aria-hidden />
                {a.startYearMonth}
              </span>
            ) : null}
            {a.currentPeriod != null ? (
              <span className="inline-flex items-center gap-1" title={t(locale, 'currentPeriod')}>
                <Layers className="h-3 w-3" aria-hidden />
                {a.currentPeriod}
                {a.totalPeriods != null ? `/${a.totalPeriods}` : ''}
              </span>
            ) : null}
            {a.expiresDate ? (
              <span className="inline-flex items-center gap-1" title={t(locale, 'expiresAt')}>
                <CalendarClock className="h-3 w-3" aria-hidden />
                {a.expiresDate}
              </span>
            ) : null}
          </div>
          {a.subscriptionLabel ? (
            <p className="text-muted-foreground">{a.subscriptionLabel}</p>
          ) : null}
          {row.note ? <p className="rounded-lg bg-muted/50 px-2 py-1.5">{row.note}</p> : null}
        </section>

        {slots.length > 0 && (
          <section className="space-y-1">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t(locale, 'quotaConsumed')}
            </h3>
            <ul className="space-y-0.5 text-muted-foreground">
              {slots.map((n) => {
                const def = defs[n - 1];
                const k = quotaKey(n);
                const used = row.quotas?.[k] ?? 0;
                const cap = row.capacity?.[k];
                return (
                  <li key={k} className="flex justify-between gap-2 tabular-nums">
                    <span>{def?.name || k}</span>
                    <span>
                      {used}
                      {cap != null ? ` / ${cap}` : ''}
                      {def?.unit ? ` ${def.unit}` : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {(row.divTasks?.length ?? 0) > 0 && (
          <section className="space-y-1.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t(locale, 'divTasks')}
            </h3>
            <div className="space-y-1">
              {row.divTasks!.map((task) => {
                const info = row.divSlots?.[task.cadence] ?? { count: 1, active: null };
                const done = divDoneSlots(row.divDone, task.id, info.count);
                return (
                  <div key={task.id} className="flex items-start gap-1.5">
                    <span className="shrink-0 pt-0.5 text-muted-foreground">{task.name}:</span>
                    <span className="flex flex-wrap gap-0.5">
                      {done.map((d, i) => (
                        <span
                          key={i}
                          className={cn(
                            'inline-flex h-5 w-5 items-center justify-center text-[12px]',
                            d ? 'text-primary' : 'text-muted-foreground/40',
                            info.active === i &&
                              'underline decoration-2 underline-offset-[5px]',
                          )}
                        >
                          <i className={faIconClass(task.icon)} aria-hidden />
                        </span>
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t(locale, 'changeLog')}
            </h3>
            {events.length > 0 && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => void clearLog()}
              >
                <Trash2 className="h-3 w-3" />
                {t(locale, 'clearChangeLog')}
              </button>
            )}
          </div>
          {loading ? (
            <p className="text-muted-foreground">{t(locale, 'loading')}</p>
          ) : events.length === 0 ? (
            <p className="text-muted-foreground">{t(locale, 'noChangeLog')}</p>
          ) : (
            <ul className="space-y-1.5">
              {events.map((ev) => (
                <LogEventRow
                  key={ev.id}
                  ev={ev}
                  locale={locale}
                  onRestore={() => void restoreEvent(ev)}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
}

function LogEventRow({
  ev,
  locale,
  onRestore,
}: {
  ev: UsageEvent;
  locale: Locale;
  onRestore: () => void;
}) {
  const meta = parseEventNote(ev.note);
  const items: ContextMenuItem[] = [
    { type: 'item', label: t(locale, 'restoreFromLog'), onSelect: onRestore },
  ];
  const { onContextMenu, menu } = useRowContextMenu(items);
  const label =
    ev.mode === 'div' && meta?.taskName
      ? `${meta.taskName} · ${Number(meta.slot ?? 0) + 1} ${meta.done ? '✓' : '○'}`
      : null;

  return (
    <>
      <li
        className="cursor-context-menu rounded-lg border border-border/70 bg-muted/30 px-2 py-1.5"
        onContextMenu={onContextMenu}
        title={t(locale, 'restoreFromLog')}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono tabular-nums">
            {ev.mode === 'div' ? (
              <span className="text-foreground">{label || 'div'}</span>
            ) : (
              <>
                {ev.usedBefore != null ? `${ev.usedBefore} → ` : ''}
                <span className="font-semibold text-foreground">{ev.usedAfter}</span>
              </>
            )}
          </span>
          <span className="shrink-0 text-[10px] uppercase text-muted-foreground">
            {ev.mode}
          </span>
        </div>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          {formatEventTime(ev.createdAt)}
          {ev.yearMonth ? ` · ${ev.yearMonth}` : ''}
        </p>
      </li>
      {menu}
    </>
  );
}

function parseEventNote(note: string | null): Record<string, unknown> | null {
  if (!note) return null;
  try {
    const parsed = JSON.parse(note);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function formatEventTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
