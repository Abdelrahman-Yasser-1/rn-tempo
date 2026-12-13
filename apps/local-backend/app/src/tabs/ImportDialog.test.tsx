import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { WEB_CAPABILITIES } from '../api/client';
import type { HttpRequest, ImportPreview } from '../api/types';
import { adminRoutes, makeApi, renderWithApi } from '../test/fakeApi';

import { ImportDialog } from './ImportDialog';

// New backend (shell/NewBackendDialog) still opens this dialog for a backend made from an API file.

const entry = (id: string, method = 'GET', extra: Record<string, unknown> = {}) => ({ id, method, path: `/${id}`, tags: ['pets'], ...extra });
const preview: ImportPreview = {
  source: 'petstore.json',
  format: 'swagger-2.0',
  hash: 'abc123',
  title: 'Pet Shop',
  total: 4,
  byTag: { pets: 3, photos: 1 },
  warnings: ['Webhooks are not supported and were skipped.'],
  firstImport: false,
  diff: {
    added: [entry('listStores'), entry('addStore', 'POST')],
    removed: [entry('deletePet', 'DELETE')],
    changed: [entry('listPets', 'GET', { customized: true, changes: ['scenario added: 429 tooManyRequests'] }), entry('createPet', 'POST', { customized: false, changes: ['request.body'] })],
    unchanged: [entry('same')],
    skipped: [],
  },
};
const applied = { ok: true, applied: { added: ['listStores', 'addStore'], removed: [], taken: ['createPet'], kept: ['listPets'], merged: [] }, notes: [], warnings: [] };

function setup(options: { web?: boolean; previewResponse?: unknown } = {}) {
  const calls: { previews: HttpRequest[]; applies: HttpRequest[] } = { previews: [], applies: [] };
  const onClose = vi.fn();
  const onDone = vi.fn();
  const api = makeApi({
    ...(options.web === true ? { capabilities: WEB_CAPABILITIES } : {}),
    pickApiFile: () => Promise.resolve({ name: 'petstore.json', text: '{"swagger":"2.0"}' }),
    admin: adminRoutes({
      'POST /import/preview': (request) => {
        calls.previews.push(request);
        return options.previewResponse ?? preview;
      },
      'POST /import/apply': (request) => {
        calls.applies.push(request);
        return applied;
      },
    }),
  });
  renderWithApi(<ImportDialog backend="/work/shop" onClose={onClose} onDone={onDone} />, api);
  return { calls, onClose, onDone };
}

const bodyOf = (request: HttpRequest | undefined): Record<string, unknown> => JSON.parse(request?.body ?? '{}') as Record<string, unknown>;

describe('AC-LP-5 importing an API file', () => {
  it('AC-LP-5 chooses a file, shows counts per tag, warnings and the diff, and applies the default choices', async () => {
    const { calls, onDone } = setup();
    const dialog = screen.getByRole('dialog', { name: 'Import an API file' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Choose a file…' }));
    const review = await screen.findByRole('dialog', { name: 'Review the import' });
    expect(bodyOf(calls.previews[0])).toEqual({ text: '{"swagger":"2.0"}', name: 'petstore.json' });
    const tags = within(review).getByRole('table', { name: 'Endpoints per tag' });
    expect(within(tags).getByRole('row', { name: /pets 3/ })).toBeInTheDocument();
    expect(within(tags).getByRole('row', { name: /photos 1/ })).toBeInTheDocument();
    expect(within(review).getByRole('list', { name: 'Warnings' })).toHaveTextContent('Webhooks');
    expect(within(review).getByRole('region', { name: 'New endpoints' })).toHaveTextContent('/listStores');
    expect(within(review).getByRole('region', { name: 'Changed endpoints' })).toHaveTextContent('scenario added: 429 tooManyRequests');
    expect(within(review).getByText('you edited it')).toBeInTheDocument();
    expect(within(review).getByRole('combobox', { name: 'What to do with GET /listPets' })).toHaveValue('keep-mine');
    expect(within(review).getByRole('combobox', { name: 'What to do with POST /createPet' })).toHaveValue('take-new');
    expect(within(review).getByRole('checkbox', { name: 'Delete DELETE /deletePet' })).not.toBeChecked();
    await userEvent.click(within(review).getByRole('button', { name: /^Apply/ }));
    await waitFor(() => { expect(calls.applies).toHaveLength(1); });
    expect(bodyOf(calls.applies[0])).toMatchObject({
      text: '{"swagger":"2.0"}',
      expectHash: 'abc123',
      choices: { add: { listStores: true, addStore: true }, remove: { deletePet: false }, change: { listPets: 'keep-mine', createPet: 'take-new' } },
    });
    await waitFor(() => { expect(onDone).toHaveBeenCalled(); });
    expect(onDone.mock.calls[0]?.[0]).toEqual(applied);
  });

  it('AC-LP-5 sends the choices made per endpoint and the select-all helpers', async () => {
    const { calls } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Choose a file…' }));
    const review = await screen.findByRole('dialog', { name: 'Review the import' });
    await userEvent.click(within(review).getByRole('button', { name: 'Select none' }));
    await userEvent.click(within(review).getByRole('checkbox', { name: 'Add GET /listStores' }));
    await userEvent.click(within(review).getByRole('button', { name: 'Delete all' }));
    await userEvent.selectOptions(within(review).getByRole('combobox', { name: 'What to do with GET /listPets' }), 'merge');
    await userEvent.click(within(review).getByRole('button', { name: 'Take the new one for all' }));
    await userEvent.selectOptions(within(review).getByRole('combobox', { name: 'What to do with POST /createPet' }), 'keep-mine');
    expect(within(review).getByRole('button', { name: 'Apply (1 added, 1 changed, 1 deleted)' })).toBeInTheDocument();
    await userEvent.click(within(review).getByRole('button', { name: /^Apply/ }));
    await waitFor(() => { expect(calls.applies).toHaveLength(1); });
    expect(bodyOf(calls.applies[0]).choices).toEqual({ add: { listStores: true, addStore: false }, remove: { deletePet: true }, change: { listPets: 'take-new', createPet: 'keep-mine' } });
  });

  it('AC-LP-5 previews an address and applies it by address', async () => {
    const { calls } = setup();
    await userEvent.type(screen.getByLabelText('From URL'), 'https://example.com/openapi.json');
    await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
    const review = await screen.findByRole('dialog', { name: 'Review the import' });
    expect(bodyOf(calls.previews[0])).toEqual({ url: 'https://example.com/openapi.json' });
    await userEvent.click(within(review).getByRole('button', { name: /^Apply/ }));
    await waitFor(() => { expect(calls.applies).toHaveLength(1); });
    expect(bodyOf(calls.applies[0])).toMatchObject({ url: 'https://example.com/openapi.json', expectHash: 'abc123' });
    expect(bodyOf(calls.applies[0])).not.toHaveProperty('text');
  });

  it('AC-LP-5 says what is wrong when the engine refuses the file', async () => {
    setup({ previewResponse: { status: 400, body: JSON.stringify({ detail: 'This is not an OpenAPI or Swagger file.' }), ms: 1, contentType: 'application/problem+json' } });
    await userEvent.click(screen.getByRole('button', { name: 'Choose a file…' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This is not an OpenAPI or Swagger file.');
    expect(screen.getByRole('dialog', { name: 'Import an API file' })).toBeInTheDocument();
  });

  it('AC-LP-5 goes back from the review to the file choice, and a cancelled dialog sends nothing', async () => {
    const { calls, onClose } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Choose a file…' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(screen.getByRole('dialog', { name: 'Import an API file' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(calls.applies).toHaveLength(0);
  });

  it('AC-LP-5 accepts a file dropped in the browser', async () => {
    const { calls } = setup({ web: true });
    const zone = screen.getByRole('region', { name: 'Drop an API file here' });
    const file = new File(['openapi: 3.0.3'], 'api.yaml', { type: 'application/yaml' });
    fireEvent.drop(zone, { dataTransfer: { files: [file] } });
    await screen.findByRole('dialog', { name: 'Review the import' });
    expect(bodyOf(calls.previews[0])).toEqual({ text: 'openapi: 3.0.3', name: 'api.yaml' });
  });

  it('AC-LP-5 shows no drop area in the desktop app', () => {
    setup();
    expect(screen.queryByRole('region', { name: 'Drop an API file here' })).not.toBeInTheDocument();
  });
});
