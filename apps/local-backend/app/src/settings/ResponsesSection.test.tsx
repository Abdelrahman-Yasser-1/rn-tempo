import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { Definition, HttpRequest } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';

import { formFrom } from './draft';
import { responsesChanges, responsesValue } from './responses';
import { SettingsPage } from './SettingsPage';

const definition: Definition = {
  name: 'shop',
  port: 8556,
  https: true,
  auth: { accessTtlMin: 30, refreshTtlDays: 30 },
  media: { maxBytes: 104_857_600 },
  responses: { success: { data: '{{body}}' }, error: { format: 'dummyjson' }, headers: { 'x-api-version': '2' } },
  responseTemplates: { notFound: { status: 404, body: { message: '{{with.message}}' } } },
  endpoints: [],
  collections: [],
};

function setup() {
  const writes: HttpRequest[] = [];
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => definition,
      'PUT /definition': (request) => (writes.push(request), JSON.parse(request.body ?? '{}') as unknown),
      'PUT /settings/responses': (request) => (writes.push(request), JSON.parse(request.body ?? '{}') as unknown),
      'GET /stats': () => ({}),
    }),
  });
  renderWithApi(<SettingsPage backend={RUNNING} onOpen={vi.fn()} request={{ section: 'responses', seq: 1 }} />, api);
  return { api, writes };
}
const section = () => screen.getByRole('region', { name: 'Responses' });
const bar = () => screen.queryByRole('region', { name: 'Unsaved changes' });
const body = (request: HttpRequest | undefined) => JSON.parse(request?.body ?? '{}') as Record<string, unknown>;

describe('Settings, Responses (T17.D4)', () => {
  it('AC-D4-30: shows the saved defaults and saves changes from the save bar with PUT /settings/responses only', async () => {
    const { writes } = setup();
    const wrap = await within(section()).findByRole('switch', { name: 'Wrap every success response' });
    expect(wrap).toBeChecked();
    expect(within(section()).getByLabelText('Success wrapper')).toHaveValue('{\n  "data": "{{body}}"\n}');
    expect(within(section()).getByLabelText('Error format')).toHaveValue('dummyjson');
    expect(within(section()).getByRole('group', { name: 'Template notFound' })).toBeInTheDocument();
    expect(within(section()).queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(bar()).toBeNull();

    await userEvent.selectOptions(within(section()).getByLabelText('Error format'), 'custom');
    expect(within(section()).getByLabelText<HTMLTextAreaElement>('Error template').value).toContain('{{message}}');
    const common = within(section()).getByRole('group', { name: 'Common headers' });
    await userEvent.click(within(common).getByRole('button', { name: '+ Add header' }));
    await userEvent.type(within(common).getByLabelText('Name 2'), 'x-trace');
    expect(bar()).toHaveTextContent('2 unsaved changes');
    expect(bar()).toHaveTextContent('error format, common headers');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(writes).toHaveLength(1);
    });
    expect(writes[0]?.path).toBe('/settings/responses');
    expect(body(writes[0])).toEqual({
      responses: { success: { data: '{{body}}' }, error: { format: 'custom', template: { success: false, status: '{{status}}', message: '{{message}}', errors: '{{errors}}' } }, headers: { 'x-api-version': '2', 'x-trace': '' } },
      responseTemplates: { notFound: { status: 404, body: { message: '{{with.message}}' } } },
    });
    expect(await screen.findByText('Saved. The app sees it on its next request.')).toBeInTheDocument();
    expect(bar()).toBeNull();
  });

  it('AC-D4-31: a wrapper without "{{body}}" or a bad template status cannot be saved and says why', async () => {
    setup();
    const wrapper = await within(section()).findByLabelText('Success wrapper');
    fireEvent.change(wrapper, { target: { value: '{ "data": 1 }' } });
    expect(within(section()).getByText(/needs "\{\{body\}\}"/)).toBeInTheDocument();
    expect(bar()).toHaveTextContent('success wrapper');
    expect(within(bar() as HTMLElement).getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(wrapper, { target: { value: '{\n  "data": "{{body}}"\n}' } });
    expect(bar()).toBeNull();
    const status = within(section()).getByLabelText('Status of notFound');
    await userEvent.clear(status);
    await userEvent.type(status, '42');
    expect(within(section()).getByText('The status of "notFound" is a number from 100 to 599.')).toBeInTheDocument();
    expect(within(bar() as HTMLElement).getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('AC-D4-32: adds and deletes response templates in the draft; Discard brings a deleted one back', async () => {
    const { writes } = setup();
    const name = await within(section()).findByLabelText('New template name');
    await userEvent.type(name, '9lives');
    await userEvent.click(within(section()).getByRole('button', { name: 'Add template' }));
    expect(within(section()).getByText(/A template name starts with a letter/)).toBeInTheDocument();
    await userEvent.clear(name);
    await userEvent.type(name, 'notFound{Enter}');
    expect(within(section()).getByText('There is already a template named "notFound".')).toBeInTheDocument();
    await userEvent.clear(name);
    await userEvent.type(name, 'gone{Enter}');
    expect(within(section()).getByRole('group', { name: 'Template gone' })).toBeInTheDocument();
    await userEvent.click(within(section()).getByRole('button', { name: 'Delete template notFound' }));
    expect(within(section()).queryByRole('group', { name: 'Template notFound' })).toBeNull();
    expect(bar()).toHaveTextContent('response templates');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Discard' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard' }));
    expect(within(section()).getByRole('group', { name: 'Template notFound' })).toBeInTheDocument();
    expect(within(section()).queryByRole('group', { name: 'Template gone' })).toBeNull();
    expect(writes).toHaveLength(0);
  });

  it('AC-D4-33: an untouched or reformatted draft has no changes, and turning everything off removes both keys', () => {
    const base = formFrom(definition).responses;
    expect(responsesChanges(base, base)).toEqual([]);
    expect(responsesChanges(base, { ...base, wrapper: '{"data":"{{body}}"}' })).toEqual([]);
    expect(responsesValue(base)).toEqual({ responses: definition.responses, responseTemplates: definition.responseTemplates });
    const off = { ...base, wrapOn: false, format: 'problem' as const, headers: [], templates: [] };
    expect(responsesChanges(base, off)).toEqual(['success wrapper', 'error format', 'common headers', 'response templates']);
    expect(responsesValue(off)).toEqual({});
  });

  it('AC-D4-34: with other changes too, one save writes the definition, then the response defaults', async () => {
    const { writes } = setup();
    await userEvent.click(await within(section()).findByRole('switch', { name: 'Wrap every success response' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign-in and OAuth' }));
    const access = within(screen.getByRole('region', { name: 'Sign-in and OAuth' })).getByLabelText('Access token lifetime');
    await userEvent.clear(access);
    await userEvent.type(access, '45');
    expect(bar()).toHaveTextContent('success wrapper, access token lifetime');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(writes).toHaveLength(2);
    });
    expect(writes.map((request) => request.path)).toEqual(['/definition', '/settings/responses']);
    expect(body(writes[0])).toMatchObject({ auth: { accessTtlMin: 45 }, responses: definition.responses });
    expect(body(writes[1])).toEqual({ responses: { error: { format: 'dummyjson' }, headers: { 'x-api-version': '2' } }, responseTemplates: definition.responseTemplates });
  });
});
