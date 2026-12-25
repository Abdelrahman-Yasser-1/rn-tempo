import { act, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';

import { signIn } from '../../../../api/test/api.ts';
import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';
import { changeLanguage } from '../../shared/i18n/i18n.ts';

let backend: Backend;

beforeAll(async () => {
  backend = await startBackend();
});
afterAll(() => backend.stop());
afterEach(() => {
  changeLanguage('en');
});

const add = (title: string, change: object = {}) =>
  backend.api.db.orm.public.Notification.create({
    topic: 'news',
    texts: { en: { title, body: `${title} in full` } },
    ...change,
  });
const rowOf = async (title: string) =>
  (await screen.findByRole('link', { name: title })).closest('tr') as HTMLElement;

it('AC-Q-1: lists what was sent: to whom, what kind, when and how many read it', async () => {
  const person = await signIn(backend.api);
  const { id: adminId } = await backend.enter('support');
  const { id } = await add('Summer sale', { adminId });
  await backend.api.db.orm.public.NotificationReceipt.create({
    userId: person.id,
    notificationId: id,
    readAt: new Date(),
  });
  await add('Your order', { userId: person.id, topic: 'account', takenBackAt: new Date() });
  open('/notifications');
  await heading('Notifications');
  const cells = within(await rowOf('Summer sale')).getAllByRole('cell');
  const today = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date());
  expect(cells.map(({ textContent }) => textContent)).toEqual([
    'Summer sale',
    'Everybody',
    'News',
    expect.stringContaining(today),
    '1',
    'Sent',
  ]);
  const other = within(await rowOf('Your order'));
  expect(other.getByRole('link', { name: 'Nour Adel' })).toHaveAttribute(
    'href',
    `/users/${person.id}`,
  );
  expect(other.getByText('Taken back')).toBeVisible();
});

it('support looks, but cannot send or take back', async () => {
  const { id } = await add('Only looking');
  await backend.enter('support');
  const { unmount } = open('/notifications');
  await rowOf('Only looking');
  expect(screen.queryByRole('link', { name: 'Write a notification' })).toBeNull();
  unmount();
  open(`/notifications/${id}`);
  await heading('Only looking');
  expect(screen.queryByRole('button', { name: 'Take back' })).toBeNull();
});

it('shows one in each language, and takes it back after a question', async () => {
  const { id } = await add('', {
    texts: { en: { title: 'Hello', body: 'Welcome' }, ar: { title: 'مرحبًا', body: 'أهلًا' } },
    link: 'items/5',
  });
  await backend.enter('admin');
  const { user } = open(`/notifications/${id}`);
  await heading('Hello');
  expect(screen.getByText('items/5')).toBeVisible();
  const preview = within(screen.getByRole('region', { name: 'In the app' }));
  expect(preview.getByText('Welcome')).toBeVisible();
  await user.click(screen.getByRole('radio', { name: 'Arabic' }));
  expect(preview.getByText('أهلًا').closest('[lang]')).toHaveAttribute('dir', 'rtl');

  await user.click(screen.getByRole('button', { name: 'Take back' }));
  const dialog = screen.getByRole('dialog', { name: 'Take this notification back?' });
  await user.click(within(dialog).getByRole('button', { name: 'Take back' }));
  expect(await screen.findByRole('status')).toHaveTextContent('It is gone from every phone.');
  expect(screen.queryByRole('button', { name: 'Take back' })).toBeNull();
  const row = await backend.api.db.orm.public.Notification.first({ id });
  expect(row?.takenBackAt).not.toBeNull();
});

it('does not say that it is sent once it is taken back', async () => {
  const { id } = await add('Sent and gone', { takenBackAt: new Date() });
  await backend.enter('admin');
  // The browser keeps this state when the page is loaded again.
  const { router } = open('/notifications');
  await act(() => router.navigate(`/notifications/${id}`, { state: { isSent: true } }));
  await heading('Sent and gone');
  expect(screen.queryByText('The notification is sent.')).toBeNull();
});

it('draws what somebody typed as text, never as HTML', async () => {
  const { id } = await add('<img src=x onerror=alert(1)>');
  await backend.enter('admin');
  const { container } = open(`/notifications/${id}`);
  await heading('<img src=x onerror=alert(1)>');
  expect(container.querySelector('img')).toBeNull();
});

it('uses the title in the language of the portal', async () => {
  await add('', {
    texts: { en: { title: 'Only here', body: 'Text' }, ar: { title: 'هنا فقط', body: 'نص' } },
  });
  await backend.enter('admin');
  changeLanguage('ar');
  open('/notifications');
  expect(await rowOf('هنا فقط')).toBeVisible();
});

it('turns the pages', async () => {
  for (let index = 0; index < 21; index += 1) {
    await add(`Page ${index}`);
  }
  await backend.enter('admin');
  const { user } = open('/notifications');
  await rowOf('Page 20');
  await user.click(screen.getByRole('button', { name: 'Older' }));
  expect(await rowOf('Page 0')).toBeVisible();
});
