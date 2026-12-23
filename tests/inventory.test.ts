import { describe, expect, it } from 'vitest';
import { exportInventory, importInventory, MAX_QUANTITY, readStoredItems, upsertItem, validQuantity } from '../src/inventory';

const row = { id: 'stored', name: 'Scroll for Gloves for ATT 60%', qty: 2, updatedAt: '2026-01-01T00:00:00.000Z', source: 'ocr' as const };
const legacy = '"Item","Quantity","UpdatedAt","Source"\r\n';

describe('inventory integrity', () => {
  it('replaces quantities without incrementing or changing the existing ID', () => {
    const next = upsertItem([row], { ...row, id: 'new', name: 'scroll for gloves for att 60 %', qty: 7, source: 'manual' });
    expect(next).toEqual([{ ...row, name: 'scroll for gloves for att 60 %', qty: 7, source: 'manual' }]);
    expect(row.qty).toBe(2);
  });

  it('keeps distinct punctuated names distinct', () => {
    expect(upsertItem([{ ...row, name: 'A-B' }], { ...row, id: 'new', name: 'AB' })).toHaveLength(2);
  });

  it('recovers valid local rows and reconciles duplicate names', () => {
    const later = { ...row, id: 'newest', qty: 3, updatedAt: '2026-01-02T00:00:00.000Z' };
    expect(readStoredItems(JSON.stringify([row, null, { ...row, qty: 1.1 }, later, { ...later, name: 'Other' }])))
      .toEqual([later]);
    expect(readStoredItems('{}')).toEqual([]);
    expect(readStoredItems('[')).toEqual([]);
  });

  it.each([0, -1, 1.25, Infinity, NaN, MAX_QUANTITY + 1, '1'])('rejects invalid quantity %j', qty => {
    expect(validQuantity(qty)).toBe(false);
  });

  it('round-trips quoted CSV, Unicode, newlines, and metadata', () => {
    const name = 'Quoted "scroll", café\nsecond line';
    expect(importInventory(exportInventory([{ ...row, name }]), () => 'imported'))
      .toEqual([{ ...row, id: 'imported', name }]);
  });

  it.each(['=1+1', '+NAME()', '-2+2', '@HEADER', "'literal"])('escapes spreadsheet prefixes and restores %s', name => {
    const csv = exportInventory([{ ...row, name }]);
    expect(csv).toContain('"' + "'" + name + '"');
    expect(importInventory(csv, () => row.id)).toEqual([{ ...row, name }]);
  });

  it('accepts older four-column exports and preserves apostrophes', () => {
    const old = legacy + '"\'literal","2","' + row.updatedAt + '","ocr"\r\n';
    expect(importInventory(old, () => row.id)).toEqual([{ ...row, name: "'literal" }]);
  });

  it('rejects an invalid replacement as a whole, including duplicate names', () => {
    const valid = '"Scroll A","2","' + row.updatedAt + '","ocr"';
    expect(() => importInventory(legacy + valid + '\n' + valid, () => row.id)).toThrow('Duplicate');
    expect(() => importInventory(legacy + valid + '\n"Scroll B","0","' + row.updatedAt + '","manual"', () => row.id)).toThrow('Invalid');
    expect(() => importInventory(legacy + '"broken', () => row.id)).toThrow('Malformed');
  });
});
