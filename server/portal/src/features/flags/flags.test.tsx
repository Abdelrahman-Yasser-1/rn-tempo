import { screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { open, startBackend, type Backend } from '../../../test/portal.tsx';
import { send } from '../../../test/send.ts';

let backend: Backend;

beforeAll(async () => {
  backend = await startBackend();
});

afterAll(() => backend.stop());

beforeEach(async () => {
  await backend.enter('admin');
  await send('PUT', '/admin/flags', { flags: { newHome: false, oldCart: true } });
});

const flags = async () =>
  ((await backend.api.request.get('/api/v1/app-config')).body as { flags: object }).flags;
const save = () => screen.getByRole('button', { name: 'Save changes' });

it('AC-B-5: changes what the app reads, and keeps what somebody else added', async () => {
  const { user } = open('/flags');
  await user.click(await screen.findByRole('switch', { name: 'newHome' }));
  await user.click(screen.getByRole('button', { name: 'Remove oldCart' }));
  await send('PUT', '/admin/flags', { flags: { newHome: false, oldCart: true, theirs: true } });
  expect(await flags()).toMatchObject({ newHome: false });
  await user.click(save());
  await screen.findByText('Saved. Phones get it at their next start.');
  expect(await flags()).toEqual({ newHome: true, theirs: true });
});

it('adds a flag, and refuses a name that the app cannot have', async () => {
  const { user } = open('/flags');
  const field = await screen.findByLabelText('Name of the flag');
  await user.type(field, '1st flag{Enter}');
  expect(field).toHaveAccessibleDescription(/^Start with a letter/);
  await user.clear(field);
  await user.type(field, 'newHome{Enter}');
  expect(field).toHaveAccessibleDescription('This flag is in the list already.');
  await user.clear(field);
  // Every object has something of this name.
  await user.type(field, 'constructor{Enter}');
  expect(screen.getByRole('switch', { name: 'constructor' })).toBeChecked();
  await user.click(save());
  await screen.findByText('Saved. Phones get it at their next start.');
  expect(Object.entries(await flags())).toContainEqual(['constructor', true]);
});

it('has nothing to save when a change is taken back', async () => {
  const { user } = open('/flags');
  const flag = await screen.findByRole('switch', { name: 'newHome' });
  await user.click(flag);
  expect(save()).toBeVisible();
  await user.click(flag);
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });
});
