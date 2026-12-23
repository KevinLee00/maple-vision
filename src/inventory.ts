export type Item = { id: string; name: string; qty: number; updatedAt: string; source: 'ocr' | 'manual' };
export const STORAGE = 'maple-scroll-scanner-v1';
export const MAX_QUANTITY = 999_999;

export function validQuantity(qty: unknown): qty is number {
  return typeof qty === 'number' && Number.isInteger(qty) && qty >= 1 && qty <= MAX_QUANTITY;
}

const itemKey = (name: string) => name.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ').replace(/ +%/g, '%');
const validName = (name: unknown): name is string =>
  typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 180;
const validDate = (date: unknown): date is string => typeof date === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(date) && Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString() === date;

export function upsertItem(items: Item[], item: Item): Item[] {
  if (!validName(item.name) || !validQuantity(item.qty)) throw new Error('Enter a valid name and quantity.');
  const key = itemKey(item.name);
  const existing = items.find(row => itemKey(row.name) === key);
  const next = { ...item, name: item.name.trim(), id: existing?.id ?? item.id };
  return existing ? items.map(row => row.id === existing.id ? next : row) : [...items, next];
}

export function readStoredItems(json: string | null): Item[] {
  let rows: unknown;
  try { rows = JSON.parse(json ?? '[]'); } catch { return []; }
  if (!Array.isArray(rows)) return [];
  const ids = new Set<string>();
  const byName = new Map<string, Item>();
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !row.id || !validName(row.name) ||
        !validQuantity(row.qty) || !validDate(row.updatedAt) || !['manual', 'ocr'].includes(row.source)) continue;
    const key = itemKey(row.name);
    const existing = byName.get(key);
    if (existing && existing.updatedAt >= row.updatedAt) continue;
    if (ids.has(row.id) && existing?.id !== row.id) continue;
    if (existing) ids.delete(existing.id);
    ids.add(row.id);
    byName.set(key, { id: row.id, name: row.name.trim(), qty: row.qty, updatedAt: row.updatedAt, source: row.source });
  }
  return [...byName.values()];
}

// A versioned header distinguishes escaped names from literal apostrophes in older exports.
const legacyHeader = 'Item,Quantity,UpdatedAt,Source';
const header = 'Item,Quantity,UpdatedAt,Source,Format';
const csvCell = (value: string | number) => '"' + String(value).replace(/"/g, '""') + '"';
const spreadsheetPrefix = /^[\s\uFEFF]*[=+\-@']/;

export function exportInventory(items: Item[]): string {
  const rows = items.map(({ name, qty, updatedAt, source }) => [
    spreadsheetPrefix.test(name) ? "'" + name : name, qty, updatedAt, source, '1',
  ].map(csvCell).join(','));
  return '\ufeff' + [header, ...rows].join('\r\n');
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\r|\n|$)/y;
  let position = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (position <= text.length) {
    field.lastIndex = position;
    const match = field.exec(text);
    if (!match) throw new Error('Malformed CSV near row ' + (rows.length + 1) + '.');
    const [, quoted, plain, delimiter] = match;
    row.push(quoted === undefined ? plain : quoted.replace(/""/g, '"'));
    if (delimiter !== ',') {
      if (row.length !== 1 || row[0] !== '') rows.push(row);
      row = [];
    }
    if (delimiter === '') break;
    position = field.lastIndex;
  }
  return rows;
}

export function importInventory(text: string, newId: () => string): Item[] {
  const [columns, ...rows] = csvRows(text);
  const matches = (value: string) => value.split(',').every((field, index) => field === columns?.[index]) &&
    columns?.length === value.split(',').length;
  const current = matches(header);
  if (!current && !matches(legacyHeader)) throw new Error('Use a Maple Vision inventory CSV.');
  if (!rows.length) throw new Error('The CSV contains no inventory entries.');
  const items = new Map<string, Item>();
  for (const [index, row] of rows.entries()) {
    const [encodedName, quantity, updatedAt, source, format] = row;
    const name = current && encodedName.startsWith("'") && spreadsheetPrefix.test(encodedName.slice(1))
      ? encodedName.slice(1) : encodedName;
    const qty = Number(quantity);
    if (row.length !== columns.length || (current && format !== '1') || !validName(name) ||
        !/^\d+$/.test(quantity) || !validQuantity(qty) || !validDate(updatedAt) ||
        (source !== 'manual' && source !== 'ocr')) {
      throw new Error('Invalid inventory data at record ' + (index + 2) + '.');
    }
    const key = itemKey(name);
    if (items.has(key)) throw new Error('Duplicate item at record ' + (index + 2) + '.');
    items.set(key, { id: newId(), name: name.trim(), qty, updatedAt, source });
  }
  return [...items.values()];
}
