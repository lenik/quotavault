import { useRef, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import {
  detectFileFormat,
  runImportStream,
  type ImportEvent,
  type ImportStats,
} from '../lib/importStream';
import { ProgressBar } from './ProgressBar';
import { cn } from '../lib/cn';
import { useEscClose } from '../hooks/useEscClose';

type Kind = 'accounts' | 'usage';

export function ImportModal({
  open,
  kind,
  locale,
  onClose,
  onDone,
}: {
  open: boolean;
  kind: Kind;
  locale: Locale;
  onClose: () => void;
  onDone: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('');
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<ImportStats | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [error, setError] = useState('');

  function resetJob() {
    setRunning(false);
    setStatus('');
    setCurrent(0);
    setTotal(0);
    setStats(null);
    setRecent([]);
    setError('');
  }

  function handleClose() {
    if (running) return;
    resetJob();
    setFile(null);
    onClose();
  }

  useEscClose(open && !running, handleClose);

  if (!open) return null;

  function onEvent(ev: ImportEvent) {
    if (ev.type === 'start') {
      setTotal(ev.total);
      setCurrent(0);
      setStatus(t(locale, 'importStarting'));
    } else if (ev.type === 'progress') {
      setCurrent(ev.current);
      setTotal(ev.total);
      setStatus(ev.status);
    } else if (ev.type === 'row') {
      setCurrent(ev.current);
      setTotal(ev.total);
      const line = `${ev.result}: ${ev.label}${ev.message ? ` — ${ev.message}` : ''}`;
      setRecent((prev) => [line, ...prev].slice(0, 8));
    } else if (ev.type === 'done') {
      setStats(ev.stats);
      setStatus(t(locale, 'importDone'));
      setCurrent(ev.stats.total);
      setTotal(ev.stats.total);
    }
  }

  async function startImport() {
    if (!file || running) return;
    setRunning(true);
    setStats(null);
    setError('');
    setRecent([]);
    try {
      const content = await file.text();
      const format = detectFileFormat(file);
      const path =
        kind === 'accounts' ? '/api/import/accounts' : '/api/import/usage';
      const result = await runImportStream(
        path,
        { format, content, filename: file.name },
        onEvent,
      );
      setStats(result);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(locale, 'fail'));
      setStatus(t(locale, 'fail'));
    } finally {
      setRunning(false);
    }
  }

  const pct = total > 0 ? Math.round((current / total) * 100) : running ? 0 : 0;
  const title =
    kind === 'accounts' ? t(locale, 'importAccounts') : t(locale, 'importUsage');

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={handleClose} aria-hidden />
      <div className="relative z-10 flex w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-xl sm:rounded-xl">
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={running}
            className="rounded-lg p-1.5 hover:bg-muted disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-4 px-4 py-4">
          <p className="text-size-meta text-muted-foreground">
            {t(locale, 'importHint')}
          </p>

          <div className="flex flex-wrap gap-2 text-sm">
            <a
              className="text-primary underline-offset-2 hover:underline"
              href={`/api/import/templates/${kind}.csv`}
              target="_blank"
              rel="noreferrer"
            >
              CSV {t(locale, 'template')}
            </a>
            <span className="text-muted-foreground">·</span>
            <a
              className="text-primary underline-offset-2 hover:underline"
              href={`/api/import/templates/${kind}.json`}
              target="_blank"
              rel="noreferrer"
            >
              JSON {t(locale, 'template')}
            </a>
          </div>

          <button
            type="button"
            className={cn(
              'flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 transition',
              'hover:border-primary/40 hover:bg-muted/40',
              file && 'border-primary/50 bg-muted/30',
            )}
            onClick={() => inputRef.current?.click()}
            disabled={running}
          >
            <FileUp className="h-8 w-8 text-muted-foreground" />
            <span className="text-sm font-medium">
              {file ? file.name : t(locale, 'chooseFile')}
            </span>
            <span className="text-size-caption text-muted-foreground">.csv / .json</span>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={(e) => {
              resetJob();
              setFile(e.target.files?.[0] ?? null);
            }}
          />

          {(running || stats || status) && (
            <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium">{status || '…'}</span>
                <span className="shrink-0 font-mono text-muted-foreground">
                  {total > 0 ? `${current}/${total} (${pct}%)` : '—'}
                </span>
              </div>
              <ProgressBar
                value={current}
                max={Math.max(total, 1)}
                tone={stats && stats.errors > 0 ? 'warn' : 'ok'}
              />
              {recent.length > 0 && (
                <ul className="max-h-28 space-y-1 overflow-y-auto font-mono text-[11px] text-muted-foreground">
                  {recent.map((line, i) => (
                    <li key={`${i}-${line}`} className="truncate">
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {stats && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label={t(locale, 'importCreated')} value={stats.created} />
              <Stat label={t(locale, 'importUpdated')} value={stats.updated} />
              <Stat label={t(locale, 'importSkipped')} value={stats.skipped} />
              <Stat label={t(locale, 'importErrors')} value={stats.errors} danger={stats.errors > 0} />
            </div>
          )}

          {stats && stats.errorMessages.length > 0 && (
            <div className="max-h-28 overflow-y-auto rounded-xl border border-red-200 bg-red-50/80 p-2 text-xs text-red-700">
              {stats.errorMessages.map((m) => (
                <p key={m}>{m}</p>
              ))}
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
          <button type="button" className="btn-ghost" onClick={handleClose} disabled={running}>
            {stats ? t(locale, 'close') : t(locale, 'cancel')}
          </button>
          {!stats && (
            <button
              type="button"
              className="btn-primary"
              disabled={!file || running}
              onClick={() => void startImport()}
            >
              {running ? t(locale, 'importing') : t(locale, 'startImport')}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  danger,
}: {
  label: string;
  value: number;
  danger?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 text-center">
      <p className="text-size-caption text-muted-foreground">{label}</p>
      <p
        className={cn(
          'font-mono text-lg font-semibold tabular-nums',
          danger && 'text-red-600',
        )}
      >
        {value}
      </p>
    </div>
  );
}
