import { screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { register } from '../../../../api/test/api.ts';
import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';

let backend: Backend;
let person: Awaited<ReturnType<typeof register>>;

beforeAll(async () => {
  backend = await startBackend();
  person = await register(backend.api);
});
beforeEach(async () => {
  await backend.api.db.orm.public.SupportMessage.where((row) => row.id.gt(0)).deleteAll();
  await backend.enter('support');
});
afterAll(() => backend.stop());

const add = (message: string, change: object = {}) =>
  backend.api.db.orm.public.SupportMessage.create({
    userId: person.id,
    topic: 'bug',
    message,
    ...change,
  });
const link = (name: string) => screen.findByRole('link', { name });

it('AC-Q-1: shows what is open first, and the rest with the filter', async () => {
  await add('The list stops');
  await add('A dark map', { topic: 'idea' });
  await add('Solved long ago', { closedAt: new Date() });
  const { user, router } = open('/support');
  await heading('Support');
  const row = (await link('The list stops')).closest('tr') as HTMLElement;
  expect(within(row).getByRole('link', { name: 'Nour Adel' })).toHaveAttribute(
    'href',
    `/users/${person.id}`,
  );
  expect(within(row).getByText('Something is broken')).toBeVisible();
  expect(within(row).getByText('Open')).toBeVisible();
  expect(screen.queryByText('Solved long ago')).toBeNull();

  await user.selectOptions(screen.getByRole('combobox', { name: 'Topic' }), 'An idea');
  // The old list stays until the new one is there.
  await waitFor(() => {
    expect(screen.queryByText('The list stops')).toBeNull();
  });
  await link('A dark map');

  await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Done');
  expect(await screen.findByText('No messages here.')).toBeVisible();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Topic' }), 'Every topic');
  await link('Solved long ago');
  // Back and a shared link show the same list.
  expect(router.state.location.search).toBe('?state=done');

  await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'Open and done');
  await link('The list stops');
  await link('Solved long ago');
});

it('starts at the first page again when the filter changes', async () => {
  for (let index = 0; index < 21; index += 1) {
    await add(`Bug ${index}`);
  }
  await add('One idea', { topic: 'idea' });
  const { user } = open('/support');
  await user.click(await screen.findByRole('button', { name: 'Older' }));
  await link('Bug 0');
  await user.selectOptions(screen.getByRole('combobox', { name: 'Topic' }), 'An idea');
  await link('One idea');
});

it('shows one in full, as text, and marks it as done and open again', async () => {
  const { id } = await add('<b>Hello</b>\nIt stops');
  const { user, container } = open(`/support/${id}`);
  await heading('Message from Nour Adel');
  expect(screen.getByText('Something is broken')).toBeVisible();
  expect(container.querySelector('main b')).toBeNull();
  expect(screen.getByText(/<b>Hello<\/b>\s+It stops/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Nour Adel' })).toBeVisible();
  expect(screen.getByRole('link', { name: person.email })).toHaveAttribute(
    'href',
    `mailto:${person.email}`,
  );

  await user.click(screen.getByRole('button', { name: 'Mark as done' }));
  expect(await screen.findByRole('status')).toHaveTextContent('The message is done.');
  expect(within(screen.getByRole('main')).getByText('The support')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Open again' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Open again' }));
  expect(await screen.findByText('The message is open again.')).toBeVisible();
  const row = await backend.api.db.orm.public.SupportMessage.first({ id });
  expect(row?.closedAt).toBeNull();
});

it('shows what is true when somebody else was faster', async () => {
  const { id } = await add('Two of us');
  const { user } = open(`/support/${id}`);
  const button = await screen.findByRole('button', { name: 'Mark as done' });
  await backend.api.db.orm.public.SupportMessage.where({ id }).updateAll({ closedAt: new Date() });
  await user.click(button);
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(await screen.findByRole('button', { name: 'Open again' })).toBeVisible();
});

it('names a long message by its start, and shows all of it on its own page', async () => {
  // A family is one sign for the reader, and eleven characters for the computer.
  const family = '👨‍👩‍👧‍👦';
  const text = `${'a'.repeat(119)}${family}${'b'.repeat(500)}`;
  await add(text);
  const { user } = open('/support');
  const start = await link(`${'a'.repeat(119)}${family}…`);
  await user.click(start);
  expect(await screen.findByText(text)).toBeVisible();
});

it('is not in the menu of a role that may not read it', async () => {
  await backend.enter('editor');
  open('/support');
  await heading('Your role cannot open this page');
});
