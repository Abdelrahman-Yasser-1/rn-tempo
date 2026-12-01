import { expect, it } from 'vitest';
import { available } from './places';
import { STOPPED } from '../test/fakeApi';
it('AC-1 hides Requests and gates Settings by role', () => {
  expect(available('requests', STOPPED, 'owner')).toBe(false);
  expect(available('settings', STOPPED, 'viewer')).toBe(false);
  expect(available('settings', STOPPED, 'editor')).toBe(false);
  expect(available('settings', STOPPED, 'admin')).toBe(true);
  expect(available('settings', STOPPED, 'owner')).toBe(true);
  for (const place of ['endpoints', 'data', 'traffic'] as const)
    expect(available(place, STOPPED, 'viewer')).toBe(true);
});
