import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { register } from '../../../../api/test/api.ts';
import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';

let backend: Backend;

beforeAll(async () => {
  backend = await startBackend();
  await register(backend.api, { firstName: 'Salma', username: 'salma' });
  await register(backend.api, { firstName: 'Omar', username: 'omar' });
});
afterAll(() => backend.stop());

const field = (name: string) => screen.getByRole('textbox', { name });
const press = (name: string) => screen.getByRole('button', { name });
const type = (name: string, value: string) => {
  fireEvent.change(field(name), { target: { value } });
};
const newest = () => backend.api.db.orm.public.Notification.orderBy((row) => row.id.desc()).first();

async function write() {
  await backend.enter('admin');
  const view = open('/notifications');
  await view.user.click(await screen.findByRole('link', { name: 'Write a notification' }));
  await heading('Write a notification');
  return view;
}

it('AC-Q-1: sends to everybody after saying how many people get it', async () => {
  const { user, path } = await write();
  type('Title', 'Summer sale');
  type('Text', 'Half price\nuntil Friday');
  await user.click(screen.getByRole('radio', { name: /^Arabic/ }));
  type('Title', 'تخفيضات الصيف');
  type('Text', 'نصف السعر');
  type('Page to open', '/items/5');
  const preview = within(screen.getByRole('region', { name: 'In the app' }));
  expect(preview.getByText('تخفيضات الصيف')).toBeVisible();

  await user.click(press('Send…'));
  const dialog = within(screen.getByRole('dialog', { name: 'Send this to everybody?' }));
  expect(await dialog.findByText('People who get it: 2')).toBeVisible();
  await user.click(dialog.getByRole('button', { name: 'Send now' }));

  await heading('Summer sale');
  expect(await screen.findByRole('status')).toHaveTextContent('The notification is sent.');
  const row = await newest();
  expect(path()).toBe(`/notifications/${row?.id}`);
  expect(row).toMatchObject({
    userId: null,
    topic: 'news',
    link: 'items/5',
    texts: {
      en: { title: 'Summer sale', body: 'Half price\nuntil Friday' },
      ar: { title: 'تخفيضات الصيف', body: 'نصف السعر' },
    },
  });
});

it('finds one person by name and sends only to them', async () => {
  const { user } = await write();
  await user.click(screen.getByRole('radio', { name: 'One person' }));
  await user.type(
    screen.getByRole('searchbox', { name: 'Name, username or email' }),
    'salm{Enter}',
  );
  await user.click(await screen.findByRole('button', { name: /Salma Adel/ }));
  expect(screen.queryByRole('searchbox')).toBeNull();
  // The button that had the focus is gone. The keyboard goes on from the same place.
  expect(screen.getByRole('group', { name: 'One person' })).toHaveFocus();
  await user.tab();
  expect(press('Choose somebody else')).toHaveFocus();
  expect(screen.getByText('Salma Adel')).toBeVisible();
  await user.selectOptions(screen.getByRole('combobox', { name: 'Topic' }), 'Account');
  type('Title', 'Your order');
  type('Text', 'It is on its way.');
  await user.click(press('Send…'));
  const dialog = within(screen.getByRole('dialog', { name: 'Send this to Salma Adel?' }));
  expect(await dialog.findByText('People who get it: 1')).toBeVisible();
  await user.click(dialog.getByRole('button', { name: 'Send now' }));
  await heading('Your order');
  const salma = await backend.api.db.orm.public.User.first({ username: 'salma' });
  expect(await newest()).toMatchObject({ userId: salma?.id, topic: 'account', link: null });
});

it('says what is missing, in which language, before it asks', async () => {
  const before = await newest();
  const { user } = await write();
  await user.click(screen.getByRole('radio', { name: 'One person' }));
  await user.click(screen.getByRole('radio', { name: /^German/ }));
  type('Title', 'Hallo');
  type('Page to open', 'https://example.com');
  await user.click(press('Send…'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('Choose who gets it.')).toBeVisible();
  expect(field('Page to open')).toBeInvalid();
  // German has a problem of its own, so it stays open.
  expect(screen.getByRole('radio', { name: 'German (needs a change)' })).toBeChecked();
  expect(field('Title')).toBeValid();
  expect(field('Text')).toBeInvalid();
  type('Text', 'Guten Tag');
  expect(field('Text')).toBeValid();
  // Now German is fine, and the next try opens what is wrong: English is always needed.
  await user.click(press('Send…'));
  expect(screen.getByRole('radio', { name: 'English (needs a change)' })).toBeChecked();
  expect(field('Title')).toBeInvalid();
  expect(await newest()).toEqual(before);
});

it('does not send to a person who would not get it', async () => {
  await backend.api.db.orm.public.User.where({ username: 'omar' }).updateAll({ wantsNews: false });
  const { user } = await write();
  await user.click(screen.getByRole('radio', { name: 'One person' }));
  await user.type(screen.getByRole('searchbox'), 'omar{Enter}');
  await user.click(await screen.findByRole('button', { name: /Omar Adel/ }));
  type('Title', 'News');
  type('Text', 'Text');
  await user.click(press('Send…'));
  const dialog = within(screen.getByRole('dialog'));
  expect(await dialog.findByText(/^Nobody would get it/)).toBeVisible();
  expect(dialog.queryByRole('button', { name: 'Send now' })).toBeNull();
});

it('gives the right reason when nobody has an account yet', async () => {
  const { user } = await write();
  await backend.api.db.orm.public.User.where((row) => row.id.gt(0)).updateAll({
    disabledAt: new Date(),
  });
  type('Title', 'News');
  type('Text', 'Text');
  await user.click(press('Send…'));
  expect(
    await within(screen.getByRole('dialog')).findByText(
      'Nobody would get it. No account can get this topic now.',
    ),
  ).toBeVisible();
  await backend.api.db.orm.public.User.where((row) => row.id.gt(0)).updateAll({ disabledAt: null });
});

it('keeps the text when sending fails', async () => {
  const { user } = await write();
  type('Title', 'Kept');
  type('Text', 'Text');
  await user.click(press('Send…'));
  await within(screen.getByRole('dialog')).findByText(/^People who get it/);
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => Promise.reject(new Error('offline'));
  await user.click(press('Send now'));
  expect(await screen.findByRole('alert')).toHaveTextContent('The server did not answer.');
  globalThis.fetch = realFetch;
  expect(field('Title')).toHaveValue('Kept');
});

it('asks before the page is left with a text on it', async () => {
  const { user, path } = await write();
  type('Title', 'Not sent');
  await user.click(screen.getByRole('link', { name: 'All notifications' }));
  await user.click(
    within(screen.getByRole('dialog', { name: 'Leave without saving?' })).getByRole('button', {
      name: 'Leave page',
    }),
  );
  await waitFor(() => {
    expect(path()).toBe('/notifications');
  });
});

it('is only for roles that may send', async () => {
  await backend.enter('support');
  open('/notifications/new');
  await heading('Your role cannot open this page');
});
