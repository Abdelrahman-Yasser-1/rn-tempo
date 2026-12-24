import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

import { heading, open, startBackend, type Backend } from '../../../test/portal.tsx';
import { send } from '../../../test/send.ts';
import { toLocalInput } from './times.ts';

/** One black point. */
const GIF = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
let backend: Backend;
let count = 0;

beforeAll(async () => {
  backend = await startBackend();
});
afterAll(() => backend.stop());
beforeEach(async () => {
  await backend.enter('editor');
});

async function add(values: object = { en: { title: 'Hello' } }) {
  const slug = `entry-${(count += 1)}`;
  await send('POST', '/admin/content', { type: 'announcement', slug, values });
  const row = await backend.api.db.orm.public.ContentEntry.first({ slug });
  const id = row?.id ?? 0;
  return {
    id,
    row: () => backend.api.db.orm.public.ContentEntry.first({ id }),
    publish: (times: object = {}, version = 1) =>
      send('POST', `/admin/content/${id}/publish`, { version, ...times }),
    inApp: (locale = 'en') =>
      backend.api.request.get(`/api/v1/content/announcement/${slug}?locale=${locale}`),
  };
}

const press = (name: string) => screen.findByRole('button', { name });
const field = (name: string) => screen.findByRole('textbox', { name });
const preview = () => screen.getByRole('region', { name: 'In the app' });
/** On a full minute, as the browser's field has it. */
const inHours = (hours: number) =>
  new Date(Math.ceil(Date.now() / 60_000) * 60_000 + hours * 3600_000).toISOString();

it('AC-B-10: writes in two languages, publishes, and goes back', async () => {
  const { user, path } = open('/content');
  await user.selectOptions(await screen.findByRole('combobox', { name: 'Type' }), 'announcement');
  await user.type(await field('Address'), 'new-shop');
  await user.click(await press('Start writing'));

  await user.type(await field('Title'), 'New shop');
  await user.type(await field('Text'), '**Come in**');
  expect(within(preview()).getByText('Come in').tagName).toBe('STRONG');
  await user.click(screen.getByRole('radio', { name: /Arabic/ }));
  await user.type(await field('Title'), 'متجر جديد');
  expect(within(preview()).getByRole('heading', { name: 'متجر جديد' })).toBeVisible();
  expect(preview()).toHaveTextContent('so people see the English text: Text.');
  await user.click(await press('Save changes'));
  await screen.findByText('Saved. People see it when you publish it.');

  await user.click(await press('Publish…'));
  await user.click(await press('Publish now'));
  await screen.findByText('Published.');
  const inApp = async (locale: string) =>
    (await backend.api.request.get(`/api/v1/content/announcement/new-shop?locale=${locale}`))
      .body as object;
  expect(await inApp('ar')).toMatchObject({
    fields: { title: 'متجر جديد', body: '**Come in**' },
    fallbackFields: ['body'],
  });
  expect(path()).toMatch(/^\/content\/\d+$/);

  await user.click(await press('Look at version 1'));
  expect(await within(screen.getByRole('dialog')).findByText('Write something to see it here.'));
  await user.click(await press('Go back to this version'));
  await screen.findByText(/^The old text is the newest version now/);
  expect(screen.getByText(/The newest text is saved, but not published/)).toBeVisible();
  expect(await inApp('en')).toMatchObject({ fields: { title: 'New shop' } });
});

it('keeps the start and the end when a planned entry is published again', async () => {
  const entry = await add();
  const times = { publishAt: inHours(30), expireAt: inHours(60) };
  await entry.publish(times);
  const { user } = open(`/content/${entry.id}`);
  await user.type(await field('Title'), '!');
  await user.click(await press('Save changes'));
  await screen.findByText(/^Saved\. People/);
  await user.click(await press('Publish…'));
  expect(screen.getByLabelText('Start')).toHaveValue(toLocalInput(times.publishAt));
  await user.click(await press('Schedule'));
  await screen.findByText('Published.');
  const row = await entry.row();
  expect(row?.publishAt?.toISOString()).toBe(times.publishAt);
  expect(row?.expireAt?.toISOString()).toBe(times.expireAt);
});

it('keeps the end when a correction is published, and offers no start', async () => {
  const entry = await add();
  const expireAt = inHours(60);
  await entry.publish({ expireAt });
  const { user } = open(`/content/${entry.id}`);
  await user.type(await field('Title'), '!');
  await user.click(await press('Save changes'));
  await screen.findByText(/^Saved\. People/);
  await user.click(await press('Publish…'));
  expect(screen.queryByLabelText('Start')).toBeNull();
  await user.click(await press('Publish now'));
  await screen.findByText('Published.');
  expect((await entry.inApp()).body).toMatchObject({ fields: { title: 'Hello!' } });
  expect((await entry.row())?.expireAt?.toISOString()).toBe(expireAt);
});

it('says when the end is before the start', async () => {
  const entry = await add();
  const { user } = open(`/content/${entry.id}`);
  await user.click(await press('Publish…'));
  fireEvent.change(screen.getByLabelText('Start'), { target: { value: toLocalInput(inHours(9)) } });
  fireEvent.change(screen.getByLabelText('End'), { target: { value: toLocalInput(inHours(8)) } });
  await user.click(await press('Schedule'));
  await screen.findByText(/later than the start/);
  expect(screen.getByLabelText('End')).toHaveAccessibleDescription(/later than the start/);
});

it('keeps what somebody typed when another editor saved first', async () => {
  const entry = await add();
  const { user } = open(`/content/${entry.id}`);
  await user.type(await field('Title'), ' from me');
  await send('PUT', `/admin/content/${entry.id}`, {
    version: 1,
    values: { en: { title: 'Hello from them' } },
  });
  await user.click(await press('Save changes'));
  expect(await screen.findByRole('alert')).toHaveTextContent('your changes are not saved');
  expect(await field('Title')).toHaveValue('Hello from me');
  // The page knows the newer version by now. It must still not save over it.
  await user.click(await press('Save changes'));
  await screen.findByRole('alert');
  expect((await entry.row())?.version).toBe(2);

  await user.click(await press('Load the newer version'));
  await waitFor(async () => {
    expect(await field('Title')).toHaveValue('Hello from them');
  });
});

it('names the language and the field that the API refused', async () => {
  const entry = await add();
  const { user } = open(`/content/${entry.id}`);
  await user.click(await screen.findByRole('radio', { name: /Arabic/ }));
  const address = async () => {
    const boxes = await screen.findAllByRole('textbox');
    const found = boxes.find((box) => box.getAttribute('dir') === 'ltr');
    if (!found) {
      throw new Error('no field for a link');
    }
    return found;
  };
  await user.type(await address(), 'example.com');
  await user.click(screen.getByRole('radio', { name: /English/ }));
  await user.click(await press('Save changes'));
  await user.click(await screen.findByRole('radio', { name: 'Arabic (needs a change)' }));
  expect(await address()).toHaveAccessibleDescription(/Start with https/);
});

it('says what is missing in English, and does not publish it', async () => {
  const entry = await add({ ar: { title: 'مرحبًا' } });
  open(`/content/${entry.id}`);
  expect(await press('Publish…')).toBeDisabled();
  expect(screen.getByText('To publish this, write it in English first: Title.')).toBeVisible();
});

it('uploads a picture, and refuses what is not one', async () => {
  const entry = await add();
  const { user } = open(`/content/${entry.id}`);
  const input = await screen.findByLabelText(/choose a picture/);
  await user.upload(input, new File(['hello'], 'fake.png', { type: 'image/png' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('This is not a picture');

  const picture = new File([Buffer.from(GIF, 'base64')], 'point.gif', { type: 'image/gif' });
  await user.upload(input, picture);
  await user.type(await field('Description of the picture'), 'A point');
  await user.click(await press('Save changes'));
  await screen.findByText(/^Saved\. People/);
  const shown = within(preview()).getByRole('img', { name: 'A point' });
  const address = shown.getAttribute('src') ?? '';
  expect((await backend.api.request.get(address)).type).toBe('image/gif');
});

it('takes an entry out of the app, then deletes it', async () => {
  const entry = await add();
  await entry.publish({ expireAt: inHours(1) });
  const { user, path } = open(`/content/${entry.id}`);
  await user.click(await press('Take out of the app'));
  const dialog = () => within(screen.getByRole('dialog'));
  await user.click(dialog().getByRole('button', { name: 'Take out of the app' }));
  await screen.findByText('People no longer see this.');
  expect((await entry.inApp()).status).toBe(404);
  await user.click(await press('Delete'));
  await user.click(dialog().getByRole('button', { name: 'Delete' }));
  await heading('Content');
  expect(path()).toBe('/content');
  expect(await entry.row()).toBeNull();
});

it('AC-B-11: a viewer reads an entry and its history, and can change nothing', async () => {
  const entry = await add();
  await backend.enter('viewer');
  const { user } = open(`/content/${entry.id}`);
  expect(await field('Title')).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Publish…' })).toBeNull();
  await user.click(await press('Look at version 1'));
  expect(await within(screen.getByRole('dialog')).findByText('Hello')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Go back to this version' })).toBeNull();
});
