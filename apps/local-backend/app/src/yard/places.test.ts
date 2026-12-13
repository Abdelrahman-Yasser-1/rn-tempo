import { expect, it } from 'vitest';
import { canEditSettings } from './places';
it('AC-1 lets admins and owners change Settings; viewers and editors see it read-only (T17.D4)', () => {
  expect(canEditSettings('viewer')).toBe(false);
  expect(canEditSettings('editor')).toBe(false);
  expect(canEditSettings('admin')).toBe(true);
  expect(canEditSettings('owner')).toBe(true);
});
