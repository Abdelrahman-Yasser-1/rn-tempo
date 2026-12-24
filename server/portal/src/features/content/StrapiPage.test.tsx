import { screen, within } from '@testing-library/react';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';

const STRAPI = 'https://cms.example.com/admin';
let backend: Backend;

beforeAll(async () => {
  backend = await startBackend({
    CMS_SOURCE: 'strapi',
    STRAPI_URL: 'http://strapi:1337',
    STRAPI_TOKEN: 't'.repeat(32),
    STRAPI_ADMIN_URL: STRAPI,
  });
});
afterAll(() => backend.stop());

const link = () => screen.getByRole('link', { name: /Open Strapi/ });

it('AC-B-13: an editor starts with the way to Strapi', async () => {
  await backend.enter('editor');
  open('/');
  await heading('Content');
  expect(link()).toHaveAttribute('href', STRAPI);
});

it('AC-B-13: the owner has no content types here, and old links lead to Strapi', async () => {
  await backend.enter('owner');
  open('/content/12');
  await heading('Content');
  expect(link()).toBeVisible();
  const menu = within(screen.getByRole('navigation'));
  expect(menu.getByRole('link', { name: 'Content' })).toBeVisible();
  expect(menu.queryByRole('link', { name: 'Content types' })).not.toBeInTheDocument();
});

it('AC-B-13: the overview does not count content', async () => {
  await backend.enter('owner');
  open('/overview');
  await screen.findByRole('heading', { name: 'People' });
  expect(screen.queryByRole('heading', { name: 'Content' })).not.toBeInTheDocument();
});
