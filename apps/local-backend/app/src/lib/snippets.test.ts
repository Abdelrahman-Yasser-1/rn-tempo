import { describe, expect, it } from 'vitest';

import { baseUrl, examplePath, FRAMEWORKS, snippetFor } from './snippets';

describe('connect snippets (T17.F3)', () => {
  it('AC-1 builds the address each client reaches this Mac on', () => {
    expect(baseUrl('mac', 'https', 8556, null)).toBe('https://localhost:8556');
    expect(baseUrl('ios-simulator', 'https', 8556, null)).toBe('https://localhost:8556');
    expect(baseUrl('android-emulator', 'https', 8556, null)).toBe('https://10.0.2.2:8556');
    expect(baseUrl('phone', 'https', 8556, '192.168.1.20')).toBe('https://192.168.1.20:8556');
    expect(baseUrl('phone', 'https', 8556, null)).toBeNull();
  });

  it('AC-2 puts the address and an example route in every framework snippet', () => {
    expect(FRAMEWORKS.map((framework) => framework.label)).toEqual([
      'Web (Vite)',
      'Web (Next.js)',
      'Web (fetch)',
      'React Native / Expo',
      'Flutter',
      'Swift',
      'Kotlin',
      'Node',
      'curl',
    ]);
    for (const { id } of FRAMEWORKS) {
      const text = snippetFor(id, 'https://localhost:8556', '/products', true)
        .blocks.map((block) => block.code)
        .join('\n');
      expect(text, id).toContain('https://localhost:8556');
      expect(text, id).toContain('products');
    }
  });

  it('AC-3 adds the CA steps only over HTTPS', () => {
    expect(snippetFor('curl', 'https://localhost:8556', '/products', true).blocks[0]?.code).toBe(
      'curl --cacert "$(mkcert -CAROOT)/rootCA.pem" https://localhost:8556/products',
    );
    expect(snippetFor('curl', 'http://localhost:8556', '/products', false).blocks[0]?.code).toBe(
      'curl http://localhost:8556/products',
    );
    expect(snippetFor('node', 'https://localhost:8556', '/products', true).blocks).toHaveLength(2);
    expect(snippetFor('node', 'http://localhost:8556', '/products', false).blocks).toHaveLength(1);
    expect(snippetFor('kotlin', 'https://10.0.2.2:8556', '/products', true).notes[0]).toContain(
      'network security config',
    );
    expect(snippetFor('swift', 'http://localhost:8556', '/products', false).notes[0]).toContain(
      'App Transport Security',
    );
  });

  it('AC-4 picks a GET route without parameters as the example', () => {
    expect(
      examplePath([
        { method: 'POST', path: '/auth/login' },
        { method: 'GET', path: '/products/:id' },
        { method: 'GET', path: '/products' },
      ]),
    ).toBe('/products');
    expect(examplePath([])).toBe('/');
  });

  it('AC-M2: every framework sends the x-tempo-access-key header in Key mode, and none does without it', () => {
    for (const { id } of FRAMEWORKS) {
      const plain = snippetFor(id, 'http://localhost:8556', '/products', false);
      const keyed = snippetFor(id, 'http://localhost:8556', '/products', false, 'K123');
      expect(plain.blocks.map((block) => block.code).join('\n'), id).not.toContain('x-tempo-access-key');
      expect(keyed.blocks.map((block) => block.code).join('\n'), id).toContain('x-tempo-access-key');
      expect(keyed.blocks.map((block) => block.code).join('\n'), id).toContain('K123');
    }
    expect(snippetFor('curl', 'http://localhost:8556', '/products', false, 'K').blocks[0]?.code).toBe("curl -H 'x-tempo-access-key: K' http://localhost:8556/products");
  });
});
