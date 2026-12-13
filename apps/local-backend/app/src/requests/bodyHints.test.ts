import { describe, expect, it } from 'vitest';

import { bodyFields, bodyGaps, starterBody } from './bodyHints';

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['title'],
  properties: {
    done: { type: 'boolean' },
    title: { type: 'string', description: 'What to do' },
    status: { enum: ['open', 'closed'] },
    tags: { type: 'array', items: { type: 'string' } },
    due: { type: ['string', 'null'], format: 'date' },
  },
};

describe('schema hints', () => {
  it('lists the fields, required first, with their types in words', () => {
    expect(bodyFields(schema)).toEqual([
      { name: 'title', type: 'string', required: true, description: 'What to do' },
      { name: 'done', type: 'boolean', required: false },
      { name: 'status', type: 'one of open, closed', required: false },
      { name: 'tags', type: 'list of string', required: false },
      { name: 'due', type: 'string (date)', required: false },
    ]);
    expect(bodyFields({ type: 'array' })).toEqual([]);
    expect(bodyFields(undefined)).toEqual([]);
  });

  it('names what a body misses or adds, reading bare variables as values', () => {
    expect(bodyGaps('{"done": {{done}}, "x": 1}', schema)).toEqual({
      notObject: false,
      missing: ['title'],
      extra: ['x'],
    });
    expect(bodyGaps('{"title": "a"}', schema)).toEqual({
      notObject: false,
      missing: [],
      extra: [],
    });
    expect(bodyGaps('[1]', schema)).toEqual({ notObject: true, missing: [], extra: [] });
    expect(bodyGaps('{"x": 1}', { ...schema, additionalProperties: true })).toEqual({
      notObject: false,
      missing: ['title'],
      extra: [],
    });
    expect(bodyGaps('', schema)).toEqual({ notObject: false, missing: [], extra: [] });
    expect(bodyGaps('{oops', schema)).toEqual({ notObject: false, missing: [], extra: [] });
  });

  it('starts from the example, or from each field with an empty value', () => {
    expect(starterBody({ endpoint: 'POST /a', example: { a: 1 } })).toBe('{\n  "a": 1\n}');
    expect(JSON.parse(starterBody({ endpoint: 'POST /a', schema }) ?? '')).toEqual({
      title: '',
      done: false,
      status: 'open',
      tags: [],
      due: '',
    });
    expect(starterBody({ endpoint: 'GET /a' })).toBeUndefined();
  });
});
