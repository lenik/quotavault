import { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '../lib/cn';

/** Interactive used/quota slider — updates % and absolute while dragging. */
export function UsageSlider({
  used,
  quota,
  color,
  disabled,
  onCommit,
  onBump,
}: {
  used: number;
  quota: number;
  color?: string | null;
  disabled?: boolean;
  onCommit: (nextUsed: number) => void;
  /** Optional ±1 via side icons; defaults to onCommit(local ± step). */
  onBump?: (delta: number) => void;
}) {
  const max = Math.max(quota, 1);
  const step = max >= 100 ? 1 : 0.1;
  const [local, setLocal] = useState(used);
  const dragging = useRef(false);

  useEffect(() => {
    if (!dragging.current) setLocal(used);
  }, [used]);

  const pct = Math.min(100, Math.round((local / max) * 1000) / 10);
  const tone =
    pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500';

  function bump(delta: number) {
    if (disabled) return;
    if (onBump) {
      onBump(delta);
      return;
    }
    const next = Math.max(0, Math.min(max, Math.round((local + delta) * 10) / 10));
    setLocal(next);
    if (next !== used) onCommit(next);
  }

  return (
    <div
      data-usage-interactive=""
      className="flex w-full min-w-0 flex-col gap-0.5"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] tabular-nums">
        <span>
          {Math.round(local * 10) / 10}
          <span className="text-muted-foreground"> / {quota}</span>
        </span>
        <span className="text-muted-foreground">{pct}%</span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          title="-1"
          disabled={disabled}
          className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          onClick={(e) => {
            e.stopPropagation();
            bump(-step);
          }}
        >
          <Minus className="h-3 w-3" />
        </button>
        <input
          type="range"
          min={0}
          max={max}
          step={step}
          value={Math.min(local, max)}
          disabled={disabled}
          className={cn(
            'h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-muted accent-current',
            '[&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none',
            '[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-foreground',
          )}
          style={{
            background: `linear-gradient(to right, ${color || 'currentColor'} ${pct}%, var(--muted) ${pct}%)`,
            color: color || undefined,
          }}
          onPointerDown={() => {
            dragging.current = true;
          }}
          onChange={(e) => setLocal(Number(e.target.value))}
          onPointerUp={(e) => {
            dragging.current = false;
            const next = Number((e.target as HTMLInputElement).value);
            setLocal(next);
            if (next !== used) onCommit(next);
          }}
          onKeyUp={(e) => {
            if (e.key === 'Enter' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              const next = Number((e.target as HTMLInputElement).value);
              if (next !== used) onCommit(next);
            }
          }}
        />
        <button
          type="button"
          title="+1"
          disabled={disabled}
          className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          onClick={(e) => {
            e.stopPropagation();
            bump(step);
          }}
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
      {!color && <span className="sr-only">{tone}</span>}
    </div>
  );
}
