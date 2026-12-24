import { TOTP } from 'otpauth';
import { expect, it } from 'vitest';

import { createSecondFactor } from './second-factor.ts';

const factor = createSecondFactor('p'.repeat(32));
const NOW = new Date('2026-12-24T10:00:00Z');
const after = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

/** What the authenticator app on the phone shows. */
function codeOf(sealed: string, at: Date): string {
  return new TOTP({ secret: factor.setup(sealed, 'x').key }).generate({ timestamp: at.getTime() });
}

it('accepts the numbers of RFC 6238', () => {
  // Appendix B, SHA1. The RFC shows eight digits, and apps use the last six.
  const sealed = factor.seal('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  for (const [seconds, code] of [
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [20000000000, '353130'],
  ] as const) {
    expect(factor.check(sealed, code, null, new Date(seconds * 1000))).toBe(
      Math.floor(seconds / 30),
    );
  }
});

it('AC-B-6: accepts a code once', () => {
  const sealed = factor.create();
  const code = codeOf(sealed, NOW);
  const step = factor.check(sealed, code, null, NOW);
  expect(step).toBeTypeOf('number');
  expect(factor.check(sealed, code, step ?? null, after(5))).toBeUndefined();
  expect(factor.check(sealed, codeOf(sealed, after(30)), step ?? null, after(30))).toBeDefined();
});

it('accepts a phone whose clock is half a minute off, and no more', () => {
  const sealed = factor.create();
  expect(factor.check(sealed, codeOf(sealed, after(-30)), null, NOW)).toBeDefined();
  expect(factor.check(sealed, codeOf(sealed, after(30)), null, NOW)).toBeDefined();
  expect(factor.check(sealed, codeOf(sealed, after(-60)), null, NOW)).toBeUndefined();
  expect(factor.check(sealed, codeOf(sealed, after(60)), null, NOW)).toBeUndefined();
});

it('gives every admin a key of their own and hides it in the database', () => {
  const [one, other] = [factor.create(), factor.create()];
  const { key, uri } = factor.setup(one, 'nour@example.com');
  expect(key).toMatch(/^[A-Z2-7]{32}$/);
  expect(factor.setup(other, 'nour@example.com').key).not.toBe(key);
  expect(one).not.toContain(key);
  expect(factor.seal(key)).not.toBe(one);
  expect(uri).toContain(`secret=${key}`);
  expect(uri).toContain('nour%40example.com');
});

it('fails on a changed or foreign secret and does not guess', () => {
  const sealed = factor.create();
  const changed = Buffer.from(sealed, 'base64url');
  changed[changed.length - 1] = (changed.at(-1) ?? 0) ^ 1;
  expect(() => factor.setup(changed.toString('base64url'), 'x')).toThrow();
  expect(() => createSecondFactor('q'.repeat(32)).setup(sealed, 'x')).toThrow();
});
