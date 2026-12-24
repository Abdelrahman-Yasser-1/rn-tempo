import { screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { register, signIn } from '../../../../api/test/api.ts';
import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';

let backend: Backend;

beforeAll(async () => {
  backend = await startBackend();
});

afterAll(() => backend.stop());

it('searches, and says so when nobody matches', async () => {
  await register(backend.api, { firstName: 'Salma', username: 'salma' });
  await register(backend.api, { firstName: 'Omar', username: 'omar' });
  await backend.enter('support');
  const { user, router } = open('/users');
  expect(await screen.findByRole('link', { name: 'Omar Adel' })).toBeVisible();

  const box = () => screen.getByRole('searchbox', { name: 'Name, username or email' });
  await user.type(box(), 'salm{Enter}');
  await waitFor(() => {
    expect(screen.queryByRole('link', { name: 'Omar Adel' })).toBeNull();
  });
  expect(screen.getByRole('link', { name: 'Salma Adel' })).toBeVisible();
  expect(router.state.location.search).toBe('?search=salm');

  await user.clear(box());
  await user.type(box(), 'nobody{Enter}');
  expect(await screen.findByText('Nobody matches “nobody”.')).toBeVisible();
});

it('disables a user after a question, and allows them again', async () => {
  const person = await signIn(backend.api);
  await backend.enter('admin');
  const { user } = open(`/users/${person.id}`);
  await heading('Nour Adel');
  await user.click(await screen.findByRole('button', { name: 'Disable user' }));

  const dialog = screen.getByRole('dialog', { name: 'Disable Nour Adel?' });
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Disable user' }));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Disable user' }),
  );
  expect(await screen.findByRole('status')).toHaveTextContent('Nour Adel is disabled.');
  const row = await backend.api.db.orm.public.User.first({ id: person.id });
  expect(row?.disabledAt).not.toBeNull();

  await user.click(await screen.findByRole('button', { name: 'Allow again' }));
  expect(await screen.findByText('Nour Adel can use the app again.')).toBeVisible();
});

it('support signs a user out everywhere, but cannot disable them', async () => {
  const person = await signIn(backend.api);
  await backend.enter('support');
  const { user } = open(`/users/${person.id}`);
  await user.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
  expect(screen.queryByRole('button', { name: 'Disable user' })).toBeNull();
  const dialog = screen.getByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Sign out everywhere' }));
  expect(await screen.findByText('Nour Adel is signed out on every device.')).toBeVisible();
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Sign out everywhere' })).toBeDisabled();
  });
});

it('asks to sign in again when the session ends, and stays at the same address', async () => {
  await backend.enter('support');
  const { user, path } = open('/users');
  await screen.findByRole('button', { name: 'Search' });
  backend.api.wait(8 * 3600);
  await user.type(screen.getByRole('searchbox'), 'late{Enter}');
  await heading('Sign in to the portal');
  expect(path()).toBe('/users');
});

it('says when a user does not exist', async () => {
  await backend.enter('support');
  open('/users/999999');
  expect(await screen.findByRole('alert')).toHaveTextContent('This does not exist any more.');
});
