import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ContentTypeDef, HttpRequest } from '../api/types';
import { adminRoutes, makeApi, reply, renderWithApi } from '../test/fakeApi';

import { ContentTypeDialog } from './ContentTypeDialog';

// Content's own place (content/ContentEntries) still opens this dialog to add or edit a type.

const article: ContentTypeDef = {
  name: 'article',
  label: 'Article',
  localized: true,
  entries: 2,
  fields: [
    { name: 'title', type: 'string', required: true },
    { name: 'tags', type: 'list' },
  ],
};

type Handler = (request: HttpRequest, params: Record<string, string>) => unknown;

function setup(extra: Record<string, Handler> = {}, type?: ContentTypeDef) {
  const seen: HttpRequest[] = [];
  const onSaved = vi.fn();
  const api = makeApi({
    admin: adminRoutes({
      'POST /content/types': (request) => (seen.push(request), { ok: true }),
      'PUT /content/types/:name': (request) => (seen.push(request), { ok: true }),
      ...extra,
    }),
  });
  renderWithApi(<ContentTypeDialog backend="/work/shop" {...(type === undefined ? {} : { type })} onClose={vi.fn()} onSaved={onSaved} />, api);
  return { seen, onSaved };
}

const bodyOf = (request: HttpRequest | undefined): Record<string, unknown> => JSON.parse(request?.body ?? '{}') as Record<string, unknown>;

describe('the content type dialog', () => {
  it('adds a type with typed fields', async () => {
    const { seen, onSaved } = setup();
    const dialog = screen.getByRole('dialog', { name: 'Add a content type' });
    // A missing name is named without asking the engine.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add type' }));
    expect(await within(dialog).findByText('Give the type a name.')).toBeInTheDocument();
    expect(seen).toHaveLength(0);
    await userEvent.type(within(dialog).getByLabelText('Name'), 'faq');
    await userEvent.type(within(dialog).getByLabelText('Label (shown in this app)'), 'FAQ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add field' }));
    await userEvent.type(within(dialog).getByLabelText('Field name'), 'reply');
    await userEvent.selectOptions(within(dialog).getByLabelText('Type'), 'richText');
    await userEvent.click(within(dialog).getByLabelText('Needed to publish'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add field' }));
    const groups = within(dialog).getAllByRole('group', { name: /^Field / });
    await userEvent.type(within(groups[1] as HTMLElement).getByLabelText('Field name'), 'level');
    await userEvent.selectOptions(within(groups[1] as HTMLElement).getByLabelText('Type'), 'enum');
    await userEvent.type(within(groups[1] as HTMLElement).getByLabelText('Allowed values (commas)'), 'easy, hard');
    await userEvent.click(within(dialog).getByLabelText('Only one entry', { exact: false }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add type' }));
    await waitFor(() => {
      expect(seen).toHaveLength(1);
    });
    expect(seen[0]).toMatchObject({ method: 'POST', path: '/content/types' });
    expect(bodyOf(seen[0])).toEqual({
      name: 'faq',
      label: 'FAQ',
      localized: true,
      singleton: true,
      fields: [
        { name: 'reply', type: 'richText', required: true },
        { name: 'level', type: 'enum', enumValues: ['easy', 'hard'] },
      ],
    });
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith('faq');
    });
  });

  it('asks for the second confirm when removing a field would delete values, then repeats with confirm', async () => {
    const calls: string[] = [];
    setup(
      {
        'PUT /content/types/:name': (request) => {
          calls.push(request.path);
          return request.path.includes('confirm=true')
            ? { ok: true }
            : reply({ detail: 'This change deletes data.', confirmRequired: true, lost: [{ kind: 'contentField', collection: 'article', field: 'tags', rows: 4 }] }, 409);
        },
      },
      article,
    );
    const dialog = screen.getByRole('dialog', { name: 'Edit Article' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove field tags' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save type' }));
    const loss = await screen.findByRole('dialog', { name: 'This deletes data' });
    expect(within(loss).getByText('The content field "article.tags" and its 4 saved values')).toBeInTheDocument();
    expect(calls).toEqual(['/content/types/article']);
    await userEvent.click(within(loss).getByRole('button', { name: 'Delete it' }));
    await waitFor(() => {
      expect(calls).toEqual(['/content/types/article', '/content/types/article?confirm=true']);
    });
  });
});
