import { cn } from '../lib/cn';

/** Cute vault mark — SVG fallback + optional raster logo. */
export function Logo({
  className,
  size = 36,
  withWordmark = false,
  wordmark = 'QuotaVault',
}: {
  className?: string;
  size?: number;
  withWordmark?: boolean;
  wordmark?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <img
        src="/logo.jpg"
        alt=""
        width={size}
        height={size}
        className="rounded-xl object-cover shadow-sm ring-1 ring-border/60"
        style={{ width: size, height: size }}
      />
      {withWordmark && (
        <span className="text-brand leading-none tracking-tight">{wordmark}</span>
      )}
    </span>
  );
}

/** Inline SVG mark when raster unavailable (favicon / tiny). */
export function LogoMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden
    >
      <defs>
        <linearGradient id="qv-shell" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="hsl(330 70% 78%)" />
          <stop offset="100%" stopColor="hsl(185 55% 75%)" />
        </linearGradient>
      </defs>
      <rect x="6" y="10" width="52" height="44" rx="14" fill="url(#qv-shell)" />
      <rect x="14" y="20" width="36" height="28" rx="8" fill="hsl(50 60% 98%)" opacity="0.92" />
      <circle cx="32" cy="34" r="7" fill="hsl(330 70% 62%)" />
      <circle cx="32" cy="34" r="3" fill="hsl(50 60% 98%)" />
      <path d="M32 41v6" stroke="hsl(330 70% 55%)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="48" cy="16" r="3" fill="hsl(50 90% 70%)" />
      <circle cx="14" cy="18" r="2" fill="hsl(185 60% 70%)" />
    </svg>
  );
}
