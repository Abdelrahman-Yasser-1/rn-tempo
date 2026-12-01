import { describe, expect, it } from 'vitest';
import { parseGuidePage, searchPages } from './parser';

const source = `---
title: Endpoints
summary: The addresses your app calls.
screen: [endpoints]
keywords: [route, api, path]
level: basics
---
Choose an endpoint.`;
describe('guide metadata and matching', () => {
  it('AC-6: parses screen lists and retains the body', () => {
    expect(parseGuidePage('endpoints', source)).toEqual({ id: 'endpoints', title: 'Endpoints', summary: 'The addresses your app calls.', screens: ['endpoints'], keywords: ['route', 'api', 'path'], level: 'basics', body: 'Choose an endpoint.' });
  });
  it('AC-6: rejects missing, duplicate and invalid metadata', () => {
    for (const invalid of [source.replace('title: Endpoints\n', ''), source.replace('screen: [endpoints]', 'screen: [requests]'), source.replace('level: basics', 'level: wizard'), source.replace('keywords: [route, api, path]', 'keywords: route'), source.replace('title: Endpoints', 'title: Endpoints\ntitle: Duplicate')]) {
      expect(() => parseGuidePage('broken', invalid)).toThrow(/broken/);
    }
  });
  it('AC-6: uses prefix, substring and ordered matching with keyword and summary discovery', () => {
    const endpoint = parseGuidePage('endpoints', source);
    const data = parseGuidePage('data', source.replace('title: Endpoints', 'title: Data').replace('keywords: [route, api, path]', 'keywords: [records]').replace('Choose an endpoint.', 'Rows.'));
    expect(searchPages([endpoint, data], 'endp').map(p => p.id)).toEqual(['endpoints']);
    expect(searchPages([endpoint, data], 'epts')[0]?.id).toBe('endpoints');
    expect(searchPages([endpoint, data], 'records').map(p => p.id)).toEqual(['data']);
    expect(searchPages([endpoint, data], 'addresses')).toHaveLength(2);
    expect(searchPages([endpoint, data], 'zzzzzz')).toEqual([]);
  });
});
