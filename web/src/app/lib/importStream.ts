import { getToken } from './api';

export type ImportStats = {
  total: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  errorMessages: string[];
};

export type ImportEvent =
  | { type: 'start'; total: number }
  | { type: 'progress'; current: number; total: number; status: string }
  | {
      type: 'row';
      current: number;
      total: number;
      result: 'created' | 'updated' | 'skipped' | 'error';
      label: string;
      message?: string;
    }
  | { type: 'done'; stats: ImportStats };

export async function runImportStream(
  path: '/api/import/accounts' | '/api/import/usage',
  payload: { format: 'csv' | 'json'; content: string; filename?: string },
  onEvent: (ev: ImportEvent) => void,
): Promise<ImportStats> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(path, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error || res.statusText);
  }
  if (!res.body) throw new Error('No response body');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalStats: ImportStats | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const ev = JSON.parse(trimmed) as ImportEvent;
      onEvent(ev);
      if (ev.type === 'done') finalStats = ev.stats;
    }
  }
  if (buffer.trim()) {
    const ev = JSON.parse(buffer.trim()) as ImportEvent;
    onEvent(ev);
    if (ev.type === 'done') finalStats = ev.stats;
  }

  if (!finalStats) {
    throw new Error('Import finished without stats');
  }
  return finalStats;
}

export function detectFileFormat(file: File): 'csv' | 'json' {
  const name = file.name.toLowerCase();
  if (name.endsWith('.json') || file.type.includes('json')) return 'json';
  return 'csv';
}
