import { describe, expect, it } from 'vitest';

import type { FieldDef } from '../api/types';
import { changedFields, changedNote, fieldProblem, previousValues, recordForm, recordValues, relationLabel, typeLabel } from './record';

const fields: FieldDef[] = [
  { name: 'name', type: 'string', required: true },
  { name: 'price', type: 'number' },
  { name: 'live', type: 'boolean' },
  { name: 'when', type: 'date' },
  { name: 'owner', type: 'relation', relationTo: 'users' },
];

describe('record editor helpers (T17.D2, design D3)', () => {
  it('AC-D3-10: names each field type in the design words, with long text by its saved value', () => {
    expect(typeLabel({ name: 'a', type: 'string' }, 'short')).toBe('text');
    expect(typeLabel({ name: 'a', type: 'string' }, 'one\ntwo')).toBe('long text');
    expect(typeLabel({ name: 'a', type: 'media' }, '')).toBe('file');
    expect(typeLabel({ name: 'a', type: 'json' }, '')).toBe('JSON');
    expect(typeLabel({ name: 'a', type: 'date' }, '')).toBe('date and time');
    expect(typeLabel({ name: 'a', type: 'relation' }, '')).toBe('relation');
  });

  it('AC-D3-11: a saved record sends only its changed fields, an emptied one as null', () => {
    const saved = recordForm(fields, { id: 1, name: 'Lamp', price: 9, live: true, when: '2026-11-17', owner: 3 });
    const form = { ...saved, price: '', live: false };
    expect(changedFields(fields, saved, form)).toEqual(['price', 'live']);
    expect(changedNote(2)).toBe('2 fields changed');
    expect(recordValues(fields, saved, form, false)).toEqual({ values: { price: null, live: false }, problems: {} });
  });

  it('AC-D3-12: a new record sends every filled field and names the values the engine would refuse', () => {
    const blank = recordForm(fields, null);
    expect(recordValues(fields, blank, { ...blank, name: 'Desk', price: '80' }, true)).toEqual({ values: { name: 'Desk', price: 80, live: false }, problems: {} });
    const wrong = recordValues(fields, blank, { ...blank, price: 'x', when: '17/11/2026', owner: '2.5' }, true);
    expect(wrong.problems).toEqual({ name: 'Required.', price: 'Must be a number.', when: 'Must be a date like 2026-11-17 or 2026-11-17T10:00:00Z.', owner: 'Must be the id of a record.' });
  });

  it('AC-D3-13: reads the field the engine refused, the values to undo, and a related record label', () => {
    expect(fieldProblem(fields, 'body.price: Must be a number.')).toEqual({ field: 'price', problem: 'Must be a number.' });
    expect(fieldProblem(fields, 'body.colour: Unknown field "colour".')).toBeNull();
    expect(fieldProblem(fields, 'No row 4.')).toBeNull();
    expect(previousValues({ id: 1, price: 9 }, ['price', 'when'])).toEqual({ price: 9, when: null });
    expect(relationLabel({ id: 3, email: 'a@b.c' }, '3')).toBe('3 · a@b.c');
    expect(relationLabel({ id: 3, count: 2 }, '3')).toBe('3');
    expect(relationLabel(undefined, '3')).toBe('3');
  });
});
