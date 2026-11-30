/** Format stored HH:mm as 24h display without forced leading zero on hour (e.g. 0:00). */
export function formatTime24(raw?: string | null): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec((raw || '0:00').trim());
  if (!m) return '0:00';
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return `${h}:${String(min).padStart(2, '0')}`;
}

/** Value for <input type="time"> — always HH:mm. */
export function toTimeInputValue(raw?: string | null): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec((raw || '0:00').trim());
  if (!m) return '00:00';
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
