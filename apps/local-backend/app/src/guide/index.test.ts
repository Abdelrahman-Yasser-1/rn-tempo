import { describe, expect, it } from 'vitest';
import { parseGuidePage, searchHits, searchPages } from './parser';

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
    expect(parseGuidePage('endpoints', source)).toEqual({ id: 'endpoints', title: 'Endpoints', summary: 'The addresses your app calls.', screens: ['endpoints'], keywords: ['route', 'api', 'path'], level: 'basics', body: 'Choose an endpoint.', questions: [] });
  });
  it('AC-6: rejects missing, duplicate and invalid metadata', () => {
    for (const invalid of [source.replace('title: Endpoints\n', ''), source.replace('screen: [endpoints]', 'screen: [nowhere]'), source.replace('level: basics', 'level: wizard'), source.replace('keywords: [route, api, path]', 'keywords: route'), source.replace('title: Endpoints', 'title: Endpoints\ntitle: Duplicate'), source.replace('level: basics', 'level: basics\ncolour: blue'), source.replace('level: basics', 'level: basics\nquestions: [How do I add one?, ]')]) {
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
  it('AC-6: J1 matches "How do I" questions and shows the question that matched', () => {
    const page = parseGuidePage('scenarios', source.replace('level: basics', 'level: basics\nquestions: [How do I show an error in my app?, How do I make a response slow?]'));
    expect(page.questions).toEqual(['How do I show an error in my app?', 'How do I make a response slow?']);
    expect(searchHits([page], 'how do I make')).toEqual([{ page, question: 'How do I make a response slow?' }]);
    expect(searchHits([page], 'endpoints')).toEqual([{ page }]);
    expect(searchHits([page], '')).toEqual([{ page }]);
  });
});
