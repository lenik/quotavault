export function ProgressBar({
  value,
  max,
  tone = 'primary',
  color,
}: {
  value: number;
  max: number;
  tone?: 'primary' | 'warn' | 'ok' | 'danger';
  /** Category color override for the fill. */
  color?: string | null;
}) {
  const pct = Math.min(100, Math.round((value / Math.max(max, 1e-9)) * 100));
  const clr = {
    primary: 'bg-primary',
    warn: 'bg-amber-500',
    ok: 'bg-emerald-500',
    danger: 'bg-red-500',
  }[tone];
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${color ? '' : clr}`}
        style={{ width: `${pct}%`, ...(color ? { background: color } : {}) }}
      />
    </div>
  );
}
