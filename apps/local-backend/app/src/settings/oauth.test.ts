import { describe, expect, it } from 'vitest';

import type { Definition } from '../api/types';

import { changesOf, definitionFrom, formFrom, needsRestart, problemsOf } from './draft';

const withOauth: Definition = {
  name: 'shop',
  port: 8556,
  https: true,
  endpoints: [],
  oauth: { enabled: true, provider: 'apple', clients: [{ clientId: 'ios-app', name: 'iOS app', redirectUris: ['acme://oauth/callback'] }] },
};

describe('the Sign-in and OAuth draft (T17.D4, S4)', () => {
  it('AC-D4-15: reads the OAuth mock and writes it back unchanged, and a backend without one keeps none', () => {
    const form = formFrom(withOauth);
    expect(form.oauth).toEqual({ present: true, enabled: true, look: 'apple', clients: [{ saved: 'ios-app', clientId: 'ios-app', redirects: ['acme://oauth/callback'] }] });
    expect(changesOf(form, form, false)).toEqual([]);
    expect(definitionFrom(withOauth, form, false).oauth).toEqual(withOauth.oauth);
    const plain: Definition = { name: 'shop', port: 8556, https: true, endpoints: [] };
    expect('oauth' in definitionFrom(plain, formFrom(plain), false)).toBe(false);
  });

  it('AC-D4-15: names each OAuth change, needs no restart, and keeps what the page does not show of a client', () => {
    const base = formFrom(withOauth);
    const form = {
      ...base,
      oauth: {
        ...base.oauth,
        enabled: false,
        look: 'google' as const,
        clients: [
          { ...base.oauth.clients[0], saved: 'ios-app', clientId: 'ios-app', redirects: ['acme://oauth/callback', ' http://localhost:3000/auth/callback '] },
          { saved: null, clientId: 'web', redirects: ['http://localhost:5173/cb'] },
        ],
      },
    };
    expect(changesOf(base, form, false)).toEqual(['OAuth mock', 'OAuth look', 'OAuth clients']);
    expect(needsRestart(base, form)).toBe(false);
    expect(definitionFrom(withOauth, form, false).oauth).toEqual({
      enabled: false,
      provider: 'google',
      clients: [
        { clientId: 'ios-app', name: 'iOS app', redirectUris: ['acme://oauth/callback', 'http://localhost:3000/auth/callback'] },
        { clientId: 'web', redirectUris: ['http://localhost:5173/cb'] },
      ],
    });
  });

  it('AC-D4-15: refuses what the engine refuses: a bad or repeated client id, no redirect, or a redirect with a # part', () => {
    const base = formFrom(withOauth);
    const clients = (list: { clientId: string; redirects: string[] }[]) => problemsOf({ ...base, oauth: { ...base.oauth, clients: list.map((client) => ({ saved: null, ...client })) } }).oauthClients;
    expect(clients([{ clientId: '', redirects: ['acme://cb'] }])).toBe('Client 1 needs a client id.');
    expect(clients([{ clientId: 'my app', redirects: ['acme://cb'] }])).toMatch(/^my app is not a client id/);
    expect(clients([{ clientId: 'a', redirects: ['acme://cb'] }, { clientId: 'a', redirects: ['acme://cb'] }])).toBe('Two clients are called a. Each client id is used once.');
    expect(clients([{ clientId: 'a', redirects: [] }])).toBe('a needs at least one redirect URI.');
    expect(clients([{ clientId: 'a', redirects: ['https://app.test/cb#x'] }])).toMatch(/^https:\/\/app\.test\/cb#x is not a redirect URI/);
    expect(clients([{ clientId: 'a', redirects: ['not a url'] }])).toMatch(/is not a redirect URI/);
    expect(clients([{ clientId: 'a.b-c', redirects: ['acme://cb', 'http://localhost:3000/cb'] }])).toBeUndefined();
  });
});
