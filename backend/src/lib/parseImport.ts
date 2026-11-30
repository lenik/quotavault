/** Lightweight CSV / JSON import parsers. */

export type RowObject = Record<string, string>;

function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, '');
}

/** Parse CSV with header row. Supports quoted fields. */
export function parseCsv(text: string): RowObject[] {
  const raw = stripBom(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!raw) return [];

  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ',') {
      row.push(field);
      field = '';
      continue;
    }
    if (ch === '\n') {
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
      continue;
    }
    field += ch;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== '') rows.push(row);

  if (rows.length === 0) return [];
  const headers = rows[0]!.map((h) => normalizeKey(h));
  const out: RowObject[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r]!;
    if (cells.every((c) => !c.trim())) continue;
    const obj: RowObject = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c]!;
      if (!key) continue;
      obj[key] = (cells[c] ?? '').trim();
    }
    out.push(obj);
  }
  return out;
}

export function parseJsonRows(text: string): RowObject[] {
  const data = JSON.parse(stripBom(text));
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.accounts)
      ? data.accounts
      : Array.isArray(data?.usage)
        ? data.usage
        : Array.isArray(data?.rows)
          ? data.rows
          : null;
  if (!list) throw new Error('JSON must be an array or { accounts|usage|rows: [] }');
  return list.map((item: unknown) => {
    if (!item || typeof item !== 'object') return {};
    const obj: RowObject = {};
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      if (v == null) continue;
      obj[normalizeKey(k)] = String(v).trim();
    }
    return obj;
  });
}

export function parseImportContent(format: 'csv' | 'json', content: string): RowObject[] {
  if (format === 'json') return parseJsonRows(content);
  return parseCsv(content);
}

/** Normalize header / key: Alias → alias, bill_day → billday, year-month → yearmonth */
export function normalizeKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

export function pick(row: RowObject, ...keys: string[]): string {
  for (const k of keys) {
    const v = row[normalizeKey(k)];
    if (v != null && String(v).trim() !== '') return String(v).trim();
  }
  return '';
}
