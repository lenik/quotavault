import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  defaultDivIcon,
  faIconClass,
  newDivTaskId,
  type DivCadence,
  type DivTask,
} from '../lib/divTasks';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';
import { FaIconPickerDialog } from './FaIconPickerDialog';

/** Editable list of div tasks (used by provider + account override). */
export function DivTaskList({
  locale,
  tasks,
  onChange,
  compact,
}: {
  locale: Locale;
  tasks: DivTask[];
  onChange: (tasks: DivTask[]) => void;
  compact?: boolean;
}) {
  const [pickingIdx, setPickingIdx] = useState<number | null>(null);

  return (
    <div className="space-y-1.5">
      {tasks.length === 0 ? (
        <p className="py-1 text-center text-[11px] text-muted-foreground">—</p>
      ) : (
        tasks.map((task, idx) => (
          <div key={task.id} className="flex items-center gap-1.5">
            <button
              type="button"
              title={t(locale, 'pickFaIcon')}
              className={cn(
                'inline-flex shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-foreground hover:bg-muted',
                compact ? 'h-7 w-7 text-xs' : 'h-8 w-8 text-sm',
              )}
              onClick={() => setPickingIdx(idx)}
            >
              <i className={faIconClass(task.icon)} aria-hidden />
            </button>
            <input
              className={cn('input min-w-0 flex-1 py-1 text-xs', compact ? 'h-7' : 'h-8')}
              placeholder={t(locale, 'divTaskName')}
              value={task.name}
              onChange={(e) => {
                const next = [...tasks];
                next[idx] = { ...next[idx]!, name: e.target.value };
                onChange(next);
              }}
            />
            <select
              className={cn('input w-[5.5rem] py-1 text-xs', compact ? 'h-7' : 'h-8')}
              value={task.cadence}
              title={t(locale, 'divCadence')}
              onChange={(e) => {
                const next = [...tasks];
                next[idx] = {
                  ...next[idx]!,
                  cadence: e.target.value as DivCadence,
                };
                onChange(next);
              }}
            >
              <option value="daily">{t(locale, 'cadenceDaily')}</option>
              <option value="weekly">{t(locale, 'cadenceWeekly')}</option>
              <option value="monthly">{t(locale, 'cadenceMonthly')}</option>
            </select>
            <button
              type="button"
              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              title={t(locale, 'delete')}
              onClick={() => onChange(tasks.filter((_, i) => i !== idx))}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))
      )}
      <button
        type="button"
        className="btn-ghost gap-1 text-xs"
        onClick={() =>
          onChange([
            ...tasks,
            {
              id: newDivTaskId(),
              name: '',
              cadence: 'weekly' as DivCadence,
              icon: defaultDivIcon(),
            },
          ])
        }
      >
        <Plus className="h-3 w-3" />
        {t(locale, 'addDivTask')}
      </button>

      {pickingIdx != null && tasks[pickingIdx] && (
        <FaIconPickerDialog
          locale={locale}
          value={tasks[pickingIdx]!.icon}
          onClose={() => setPickingIdx(null)}
          onPick={(icon) => {
            const next = [...tasks];
            next[pickingIdx] = { ...next[pickingIdx]!, icon };
            onChange(next);
          }}
        />
      )}
    </div>
  );
}

/** Account form: inherit provider defaults unless overridden. */
export function DivTasksEditor({
  locale,
  override,
  tasks,
  inherited,
  onOverrideChange,
  onChange,
}: {
  locale: Locale;
  override: boolean;
  tasks: DivTask[];
  inherited: DivTask[];
  onOverrideChange: (override: boolean, seed: DivTask[]) => void;
  onChange: (tasks: DivTask[]) => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-border p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-size-meta font-medium text-muted-foreground">
            {t(locale, 'divTasks')}
          </p>
          <p className="text-[10px] text-muted-foreground/80">
            {override ? t(locale, 'divTasksOverride') : t(locale, 'divTasksFromPlan')}
            {' · '}
            {t(locale, 'divTasksHint')}
          </p>
        </div>
        {override ? (
          <button
            type="button"
            className="btn-ghost shrink-0 text-xs"
            onClick={() => onOverrideChange(false, [])}
          >
            {t(locale, 'divTasksUsePlan')}
          </button>
        ) : (
          <button
            type="button"
            className="btn-ghost shrink-0 text-xs"
            onClick={() =>
              onOverrideChange(
                true,
                inherited.map((d) => ({ ...d, id: newDivTaskId() })),
              )
            }
          >
            {t(locale, 'divTasksCustomize')}
          </button>
        )}
      </div>

      {override ? (
        <DivTaskList locale={locale} tasks={tasks} onChange={onChange} />
      ) : inherited.length === 0 ? (
        <p className="py-2 text-center text-[11px] text-muted-foreground">—</p>
      ) : (
        <ul className="space-y-1">
          {inherited.map((task) => (
            <li
              key={task.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2 py-1 text-xs text-muted-foreground"
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <i className={cn(faIconClass(task.icon), 'shrink-0')} aria-hidden />
                <span className="truncate">{task.name}</span>
              </span>
              <span className="shrink-0 tabular-nums opacity-70">
                {task.cadence === 'daily'
                  ? t(locale, 'cadenceDaily')
                  : task.cadence === 'weekly'
                    ? t(locale, 'cadenceWeekly')
                    : t(locale, 'cadenceMonthly')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
