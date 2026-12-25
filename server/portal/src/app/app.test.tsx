import { screen, within } from '@testing-library/react';
import type { Role } from 'api/contract/admin/roles.ts';
import axe from 'axe-core';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { register } from '../../../api/test/api.ts';
import { heading, open, startBackend, type Backend } from '../../test/portal.tsx';
import { send } from '../../test/send.ts';
import { ar } from '../shared/i18n/ar.ts';
import { en } from '../shared/i18n/en.ts';
import { changeLanguage } from '../shared/i18n/i18n.ts';

let backend: Backend;
let userId: number;
let entryId: number;
let notificationId: number;
let messageId: number;

beforeAll(async () => {
  backend = await startBackend();
  userId = (await register(backend.api)).id;
  await backend.enter('owner');
  const values = { en: { title: 'Hello', body: '# Heading\n\n- one' } };
  await send('POST', '/admin/content', { type: 'announcement', slug: 'hello', values });
  notificationId = (
    await backend.api.db.orm.public.Notification.create({ topic: 'news', texts: values })
  ).id;
  messageId = (
    await backend.api.db.orm.public.SupportMessage.create({
      userId,
      topic: 'bug',
      message: 'Hello',
    })
  ).id;
  entryId = (await backend.api.db.orm.public.ContentEntry.first())?.id ?? 0;
});

afterAll(() => backend.stop());

afterEach(() => {
  changeLanguage('en');
});

const ALL = [
  'Overview',
  'Users',
  'Notifications',
  'Support',
  'Content',
  'Content types',
  'App settings',
  'Feature flags',
  'Admins',
  'Audit log',
];
/** Written by hand from the table in the spec, so that it can disagree with the code. */
const MENU: Record<Role, readonly string[]> = {
  owner: ALL,
  admin: [
    'Overview',
    'Users',
    'Notifications',
    'Support',
    'Content',
    'Content types',
    'App settings',
    'Feature flags',
  ],
  editor: ['Content'],
  support: ['Users', 'Notifications', 'Support'],
  viewer: ['Overview', 'Content', 'Audit log'],
};
const ADDRESS: Record<string, string> = {
  Overview: '/overview',
  Users: '/users',
  Notifications: '/notifications',
  Support: '/support',
  Content: '/content',
  'Content types': '/content-types',
  'App settings': '/app-settings',
  'Feature flags': '/flags',
  Admins: '/admins',
  'Audit log': '/audit',
};

describe.each(Object.entries(MENU))('AC-B-11: %s', (role, menu) => {
  it('sees the pages of the role and starts on the first', async () => {
    await backend.enter(role as Role);
    open('/');
    await heading(menu[0] ?? '');
    const links = within(screen.getByRole('navigation', { name: 'Pages' })).queryAllByRole('link');
    expect(links.map(({ textContent }) => textContent)).toEqual(menu);
  });

  it('cannot open the other pages by their address', async () => {
    await backend.enter(role as Role);
    for (const name of ALL.filter((page) => !menu.includes(page))) {
      const { unmount } = open(ADDRESS[name] ?? '');
      await heading('Your role cannot open this page');
      unmount();
    }
  });
});

it('says when an address does not exist', async () => {
  await backend.enter('viewer');
  open('/nothing/here');
  await heading('This page does not exist');
});

it('moves the focus to the page that was chosen', async () => {
  await backend.enter('owner');
  const { user } = open('/');
  await user.click(await screen.findByRole('link', { name: 'Users' }));
  await heading('Users');
  expect(screen.getByRole('main')).toHaveFocus();
});

describe.each(['en', 'ar'] as const)('in %s', (language) => {
  it.each([
    ...Object.values(ADDRESS),
    '/users/one',
    '/notifications/one',
    '/notifications/new',
    '/support/one',
    '/content/one',
    '/content-types/announcement',
    '/sign-in',
    '/invite#wrong-token-of-an-invite',
  ])('%s is usable with a screen reader', async (path) => {
    changeLanguage(language);
    expect(document.documentElement).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
    if (path === '/sign-in') {
      backend.signOut();
    } else {
      await backend.enter('owner');
    }
    const { container } = open(
      path
        .replace('/users/one', `/users/${userId}`)
        .replace('/notifications/one', `/notifications/${notificationId}`)
        .replace('/support/one', `/support/${messageId}`)
        .replace('/content/one', `/content/${entryId}`),
    );
    await screen.findByRole('heading', { level: 1 });
    const { loading } = (language === 'ar' ? ar : en).common;
    await expect.poll(() => screen.queryByText(loading)).toBeNull();
    // Colours need a real browser. The tests of the app's theme check them.
    const { violations } = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
  });
});

it('has the same placeholders in both languages', () => {
  const collect = (texts: object, path = ''): string[] =>
    Object.entries(texts).flatMap(([key, value]: [string, unknown]) =>
      typeof value === 'string'
        ? [`${path}${key} ${(value.match(/{{\w+}}/g) ?? []).sort().join(' ')}`]
        : collect(value as object, `${path}${key}.`),
    );
  expect(collect(ar)).toEqual(collect(en));
});
