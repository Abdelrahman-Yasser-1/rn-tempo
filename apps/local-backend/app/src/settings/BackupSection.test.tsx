import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { WEB_CAPABILITIES } from '../api/client';
import type { BackendStatus, ContractReport } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';

import { BackupSection } from './BackupSection';

const report: ContractReport = {
  ok: false,
  missing: [{ method: 'GET', path: '/v1/orders' }],
  extra: [{ method: 'GET', path: '/health' }],
  methodMismatches: [{ method: 'PUT', path: '/v1/cart', backendMethods: ['PATCH'] }],
  differences: [{ method: 'GET', path: '/v1/products', status: '200', property: 'products[].price', kind: 'type', expected: 'number', actual: 'string', message: 'products[].price is a string, the file says number' }],
  unchecked: [],
  counts: { fileEndpoints: 3, backendEndpoints: 3, matched: 1 },
};

function setup({ backend = RUNNING, web = false }: { backend?: BackendStatus; web?: boolean } = {}) {
  const api = makeApi({
    ...(web ? { capabilities: WEB_CAPABILITIES } : {}),
    admin: adminRoutes({ 'GET /types': () => ({ fileName: 'shop-api.ts', text: 'export type Product = { id: string };\n' }) }),
    exportSnapshot: vi.fn(() => Promise.resolve('/backups/shop.zip')),
    restoreSnapshot: vi.fn(() => Promise.resolve({ ...STOPPED, path: '/work/shop-restored', name: 'shop-restored' })),
    checkOpenapi: vi.fn(() => Promise.resolve({ code: 1, stdout: JSON.stringify(report), stderr: '' })),
    removeBackend: vi.fn(() => Promise.resolve()),
    reveal: vi.fn(() => Promise.resolve()),
  });
  const onOpen = vi.fn();
  const onRemoved = vi.fn();
  renderWithApi(<BackupSection backend={backend} onOpen={onOpen} onRemoved={onRemoved} />, api);
  return { api, onOpen, onRemoved };
}

describe('Settings, Backup (T17.D4, S8)', () => {
  it('AC-D4-39: exports a backup and restores one into a new folder, then opens it', async () => {
    const { api, onOpen } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Export backup…' }));
    expect(api.exportSnapshot).toHaveBeenCalledWith('/work/shop');
    expect(await screen.findByText(/Backup saved to \/backups\/shop\.zip/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Restore into new folder…' }));
    expect(await screen.findByText('Restored into /work/shop-restored.')).toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledWith('/work/shop-restored');
  });

  it('AC-D4-40: checks the backend against an OpenAPI file and lists each difference', async () => {
    const { api } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Check against OpenAPI file…' }));
    const result = await screen.findByLabelText('Check result');
    expect(within(result).getByRole('status')).toHaveTextContent('3 differences from the file.');
    const rows = within(result).getAllByRole('row').map((row) => row.textContent);
    expect(rows).toEqual(['EndpointDifference', 'GET /v1/ordersMissing from this backend.', 'PUT /v1/cartExists here as PATCH.', 'GET /v1/productsproducts[].price is a string, the file says number']);
    expect(result).toHaveTextContent('1 endpoints exist only here. That is fine.');
    vi.mocked(api.checkOpenapi).mockResolvedValue({ code: 2, stdout: '', stderr: 'mockyard-engine: That file is not OpenAPI 3.\n' });
    await userEvent.click(screen.getByRole('button', { name: 'Check against OpenAPI file…' }));
    expect(await screen.findByText('That file is not OpenAPI 3.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Check result')).toBeNull();
  });

  it('AC-D4-41: Remove asks for the name first and says the folder stays', async () => {
    const { api, onRemoved } = setup();
    const block = screen.getByRole('group', { name: 'Remove this backend' });
    expect(block).toHaveTextContent('Stops shop and removes it from the list. The folder and its data stay on disk');
    await userEvent.click(within(block).getByRole('button', { name: 'Remove…' }));
    let dialog = screen.getByRole('dialog', { name: 'Remove shop?' });
    expect(dialog).toHaveTextContent('Its folder and all its data stay on your disk');
    const confirm = within(dialog).getByRole('button', { name: 'Remove from list' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText('Type shop to confirm'), 'sho');
    expect(confirm).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.removeBackend).not.toHaveBeenCalled();
    await userEvent.click(within(block).getByRole('button', { name: 'Remove…' }));
    dialog = screen.getByRole('dialog', { name: 'Remove shop?' });
    await userEvent.type(within(dialog).getByLabelText('Type shop to confirm'), 'shop{Enter}');
    await waitFor(() => {
      expect(onRemoved).toHaveBeenCalled();
    });
    expect(api.removeBackend).toHaveBeenCalledWith('/work/shop');
  });

  it('AC-D4-42: saves TypeScript types while running and opens the folder; stopped or in a browser it says what it can do', async () => {
    const { api } = setup();
    vi.mocked(api.saveExport).mockResolvedValue('/work/shop-api.ts');
    await userEvent.click(screen.getByRole('button', { name: 'Save TypeScript types…' }));
    expect(api.saveExport).toHaveBeenCalledWith('shop-api', 'ts', 'export type Product = { id: string };\n');
    expect(await screen.findByText('Saved to /work/shop-api.ts.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open folder' }));
    expect(api.reveal).toHaveBeenCalledWith('/work/shop', 'folder');
  });

  it('AC-D4-42: a stopped backend in a browser has no types button or Open folder, and its folder stays on the server', () => {
    setup({ backend: STOPPED, web: true });
    expect(screen.getByText('Start shop to save its types.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open folder' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Remove this backend' })).toHaveTextContent('Removes shop from the list. The folder and its data stay in the backends directory of the server');
  });
});
