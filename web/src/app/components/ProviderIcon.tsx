import { cn } from '../lib/cn';

/** Provider icon image, or letter fallback tinted with provider color. */
export function ProviderIcon({
  name,
  color,
  iconUrl,
  size = 28,
  className,
}: {
  name?: string | null;
  color?: string | null;
  iconUrl?: string | null;
  size?: number;
  className?: string;
}) {
  const label = (name || '?').trim();
  const letter = label.slice(0, 1).toUpperCase() || '?';
  if (iconUrl) {
    return (
      <img
        src={iconUrl}
        alt=""
        width={size}
        height={size}
        className={cn('shrink-0 rounded-md object-cover ring-1 ring-border/50', className)}
        style={{ width: size, height: size }}
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-foreground/80 ring-1 ring-border/40',
        className,
      )}
      style={{
        width: size,
        height: size,
        backgroundColor: color || '#e2e8f0',
      }}
      title={label}
    >
      {letter}
    </span>
  );
}
