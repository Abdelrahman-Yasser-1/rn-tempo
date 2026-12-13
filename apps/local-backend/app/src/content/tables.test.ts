import { describe, expect, it } from 'vitest';

import type { Definition, FieldDef } from '../api/types';
import { cellDraft, cellText, cellValue, duplicateValues, nextSort, planImport, servedAt, tableSummary, unchanged } from './tables';

const price: FieldDef = { name: 'price', type: 'number' };
const title: FieldDef = { name: 'title', type: 'string', required: true };
const active: FieldDef = { name: 'active', type: 'boolean' };
const extra: FieldDef = { name: 'extra', type: 'json' };

describe('Tables helpers (T17.D2)', () => {
  it('AC-D2-1: a cell shows plain text, cut at 60 characters', () => {
    expect(cellText(null)).toBe('');
    expect(cellText(true)).toBe('true');
    expect(cellText({ a: 1 })).toBe('{"a":1}');
    expect(cellText('x'.repeat(80))).toHaveLength(58);
  });

  it('AC-D2-2: a cell editor starts from the value and saves it the way the record form reads it', () => {
    const row = { id: 1, title: 'Lamp', price: 9.5, active: true, extra: { tags: ['a'] } };
    expect(cellDraft(price, row)).toBe('9.5');
    expect(cellDraft(active, row)).toBe('true');
    expect(cellDraft(extra, row)).toBe('{"tags":["a"]}');
    expect(cellValue(price, '12')).toEqual({ value: 12 });
    expect(cellValue(price, 'twelve')).toEqual({ problem: 'Must be a number.' });
    expect(cellValue(price, '')).toEqual({ value: null });
    expect(cellValue(title, '')).toEqual({ problem: 'Required.' });
    expect(cellValue(active, 'false')).toEqual({ value: false });
    expect(cellValue(extra, '{bad')).toEqual({ problem: 'Must be valid JSON.' });
    expect(unchanged(price, row, '9.5')).toBe(true);
    expect(unchanged(price, row, '10')).toBe(false);
  });

  it('AC-D2-3: Duplicate copies the field values without the id', () => {
    expect(duplicateValues([title, price, active], { id: 4, title: 'Lamp', price: null, active: false, stray: 1 })).toEqual({ title: 'Lamp', active: false });
  });

  it('AC-D2-4: an import keeps the table fields and names the columns it leaves out', () => {
    const plan = planImport([title, price], [{ id: 9, title: 'A', price: 1, colour: 'red' }, { title: 'B', size: 'L' }]);
    expect(plan.rows).toEqual([{ title: 'A', price: 1 }, { title: 'B' }]);
    expect(plan.columns).toEqual(['title', 'price']);
    expect(plan.skipped).toEqual(['colour', 'size']);
    expect(planImport([title], [{ title: 'A' }], ['title', ' notes ']).skipped).toEqual(['notes']);
  });

  it('AC-D2-5: the header says how many records, where the table is served and how many fields', () => {
    const definition = {
      name: 'shop',
      endpoints: [
        { id: 'a', method: 'GET', path: '/v1/products', type: 'crud', collection: 'products', action: 'list' },
        { id: 'b', method: 'GET', path: '/v1/products/:id', type: 'crud', collection: 'products', action: 'get' },
        { id: 'c', method: 'GET', path: '/v1/orders', type: 'crud', collection: 'orders', action: 'list' },
      ],
    } as unknown as Definition;
    const paths = servedAt(definition, 'products');
    expect(paths).toEqual(['/v1/products']);
    expect(tableSummary({ name: 'products', fields: [title, price], rows: 3 }, 148, paths)).toBe('148 records · served at /v1/products · 2 fields');
    expect(tableSummary({ name: 'tags', fields: [title], rows: 1 }, undefined, [])).toBe('1 record · 1 field');
  });

  it('AC-D2-6: a header click sorts up, then down, then back to the engine order', () => {
    expect(nextSort(null, 'price')).toEqual({ field: 'price', desc: false });
    expect(nextSort({ field: 'price', desc: false }, 'price')).toEqual({ field: 'price', desc: true });
    expect(nextSort({ field: 'price', desc: true }, 'price')).toBeNull();
    expect(nextSort({ field: 'price', desc: true }, 'title')).toEqual({ field: 'title', desc: false });
  });
});
