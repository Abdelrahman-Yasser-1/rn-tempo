import { screen, within } from '@testing-library/react';
import { AUDIT_ACTIONS } from 'api/contract/admin/reports.ts';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { register } from '../../../../api/test/api.ts';
import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';
import { i18n } from '../../shared/i18n/i18n.ts';
import { flatten } from './changes.ts';

let backend: Backend;

beforeAll(async () => {
  backend = await startBackend();
});

afterAll(() => backend.stop());

it.each(['en', 'ar'])('has a text for everything the API writes down: %s', (lng) => {
  const missing = AUDIT_ACTIONS.filter(
    (action) => !i18n.exists(`audit.actions.${action}`, { lng, fallbackLng: lng }),
  );
  expect(missing).toEqual([]);
});

it('AC-B-6: shows who changed what, with the old and the new value', async () => {
  const user = await register(backend.api);
  await backend.enter('owner');
  await fetch(`/api/v1/admin/users/${user.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ disabled: true }),
  });
  open('/audit');
  await heading('Audit log');
  const row = (await screen.findByText('Disabled a user')).closest('tr') as HTMLElement;
  expect(within(row).getByText('The owner')).toBeVisible();
  expect(within(row).getByText(`User ${user.id}`)).toBeVisible();
  expect(within(row).getByText('disabled').closest('li')).toHaveTextContent('disabledNo Yes');
});

it('turns the pages, and keeps the page in the address', async () => {
  await backend.enter('owner');
  const at = new Date();
  for (let index = 0; index < 25; index += 1) {
    await backend.api.db.orm.public.AuditEntry.create({
      at,
      adminId: null,
      adminName: 'Somebody',
      action: index === 0 ? 'from.the-future' : 'flags.update',
      target: 'app-config',
      changes: {},
    });
  }
  const { user, router } = open('/audit');
  expect(await screen.findByText(/^1 to 20 of/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Newer' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Older' }));
  expect(await screen.findByText(/^21 to/)).toBeVisible();
  expect(router.state.location.search).toBe('?page=2');
  // A newer API may write actions that this website does not know.
  expect(await screen.findByText('from.the-future')).toBeVisible();
});

it('shows the one value of a group that changed', () => {
  const from = { ios: '1.0.0', android: '1.0.0' };
  expect(flatten({ latestVersion: { from, to: { ...from, ios: '1.1.0' } } })).toEqual([
    { field: 'latestVersion.ios', from: '1.0.0', to: '1.1.0' },
  ]);
});
