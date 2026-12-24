import { screen, within } from '@testing-library/react';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';
import { send } from '../../../test/send.ts';

let backend: Backend;
beforeAll(async () => {
  backend = await startBackend();
  await backend.enter('admin');
});
afterAll(() => backend.stop());

const press = (name: string) => screen.findByRole('button', { name });
const fieldsOf = async (name: string) =>
  (await backend.api.db.orm.public.ContentType.first({ name }))?.fields as { name: string }[];
const last = async () => {
  const groups = await screen.findAllByRole('group');
  return within(groups.at(-1) ?? document.body);
};

it('adds a type with a list to choose from, and writers get its fields', async () => {
  const { user, router } = open('/content-types');
  await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'store-event');
  await user.click(await press('Add type'));
  await heading('Store event');
  await user.click(await press('Add a field'));
  await user.selectOptions((await last()).getByRole('combobox'), 'select');
  await user.click(await press('Save changes'));
  const name = () => screen.getAllByRole('textbox', { name: 'Name in the code' }).at(-1);
  expect(name()).toHaveAccessibleDescription(/Start with a small letter/);

  await user.type((await last()).getByRole('textbox', { name: 'Label' }), 'City');
  await user.type((await last()).getByRole('textbox', { name: 'Name in the code' }), 'city');
  await user.type((await last()).getByRole('textbox', { name: 'Options' }), 'Cairo{Enter}Berlin');
  await user.click(await press('Move up: City'));
  await user.click(await press('Save changes'));
  await screen.findByText('Saved.');
  expect((await fieldsOf('store-event')).map((field) => field.name)).toEqual(['city', 'title']);
  expect((await last()).getByRole('textbox', { name: 'Name in the code' })).toHaveAttribute(
    'readonly',
  );

  await send('POST', '/admin/content', { type: 'store-event', slug: 'fair', values: {} });
  const row = await backend.api.db.orm.public.ContentEntry.first({ slug: 'fair' });
  await router.navigate(`/content/${row?.id ?? 0}`);
  const city = await screen.findByRole('combobox', { name: 'City' });
  expect(
    within(city)
      .getAllByRole('option')
      .map(({ textContent }) => textContent),
  ).toEqual(['Not set', 'Cairo', 'Berlin']);
});

it('protects what the app reads', async () => {
  open('/content-types/announcement');
  await heading('Announcement');
  expect((await screen.findAllByText(/The app reads this field/)).length).toBe(5);
  expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull();
});

it('does not undo what another admin changed', async () => {
  await send('POST', '/admin/content-types', {
    name: 'shared',
    fields: [{ name: 'title', kind: 'text', label: 'Title' }],
  });
  const { user } = open('/content-types/shared');
  await user.type(await screen.findByRole('textbox', { name: 'Label' }), ' line');
  const title = { name: 'title', kind: 'text', label: 'Title', required: false };
  await send('PUT', '/admin/content-types/shared', {
    seen: [{ ...title, locked: false }],
    fields: [title, { ...title, name: 'theirs' }],
  });
  await user.click(await press('Save changes'));
  expect(await screen.findByRole('alert')).toHaveTextContent('your changes are not saved');
  expect((await fieldsOf('shared')).map(({ name }) => name)).toEqual(['title', 'theirs']);
  expect(screen.getByRole('textbox', { name: 'Label' })).toHaveValue('Title line');
});

it('removes a type without entries', async () => {
  await send('POST', '/admin/content-types', {
    name: 'old',
    fields: [{ name: 'title', kind: 'text', label: 'Title' }],
  });
  const { user } = open('/content-types/old');
  await user.click(await press('Remove this type'));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove this type' }),
  );
  await heading('Content types');
  expect(await fieldsOf('old')).toBeUndefined();
});
