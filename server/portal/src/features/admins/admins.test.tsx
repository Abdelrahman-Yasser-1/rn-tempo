import { screen, within } from '@testing-library/react';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { addAdmin } from '../../../../api/test/portal.ts';
import { open, startBackend, type Backend } from '../../../test/portal.tsx';

let backend: Backend;

beforeAll(async () => {
  backend = await startBackend();
});

afterAll(() => backend.stop());

it('AC-B-6: invites somebody with the smallest role, and withdraws the invite', async () => {
  await backend.enter('owner');
  const { user } = open('/admins');
  await user.type(await screen.findByLabelText('Email'), 'sara@team.example.com');
  await user.click(screen.getByRole('button', { name: 'Send invite' }));
  expect(
    await screen.findByText(/^The invite to sara@team.example.com is on its way/),
  ).toBeVisible();
  expect(backend.api.mails.at(-1)).toMatchObject({ to: 'sara@team.example.com' });
  const name = 'Withdraw the invite to sara@team.example.com';
  const button = await screen.findByRole('button', { name });
  expect(button.closest('tr')).toHaveTextContent('Viewer');
  await user.click(button);
  expect(await screen.findByText('The invite is withdrawn.')).toBeVisible();
  expect(await screen.findByText('No invite is open.')).toBeVisible();
});

it('AC-B-7: offers nothing that changes or makes an owner', async () => {
  await backend.enter('owner');
  const other = await addAdmin(backend.api, 'owner');
  const { user } = open('/admins');
  const row = (await screen.findByText(other.email)).closest('tr') as HTMLElement;
  expect(within(row).queryByRole('button')).toBeNull();
  expect(within(row).queryByRole('combobox')).toBeNull();
  const roles = within(screen.getByLabelText('Role')).getAllByRole('option');
  expect(roles.map(({ textContent }) => textContent)).toEqual([
    'Admin',
    'Editor',
    'Support',
    'Viewer',
  ]);
  await user.type(screen.getByLabelText('Email'), other.email);
  await user.click(screen.getByRole('button', { name: 'Send invite' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('This is an owner.');
});

it('changes a role after a question, and disables an account', async () => {
  await backend.enter('owner');
  const person = await addAdmin(backend.api, 'viewer');
  const read = () => backend.api.db.orm.public.Admin.first({ id: person.id });
  const { user } = open('/admins');
  const row = async () => (await screen.findByText(person.email)).closest('tr') as HTMLElement;
  await user.selectOptions(within(await row()).getByRole('combobox'), 'Support');
  expect((await read())?.role).toBe('viewer');
  await user.click(screen.getByRole('button', { name: 'Change role' }));
  expect(await screen.findByText('The viewer has the role Support now.')).toBeVisible();
  expect((await read())?.role).toBe('support');

  await user.click(within(await row()).getByRole('button', { name: 'Disable The viewer' }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Disable' }));
  expect(await screen.findByText('The viewer is disabled.')).toBeVisible();
  expect((await read())?.disabledAt).not.toBeNull();
});
