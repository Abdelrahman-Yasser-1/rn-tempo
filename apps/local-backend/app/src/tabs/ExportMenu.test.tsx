import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi } from '../test/fakeApi';

import { ExportMenu } from './ExportMenu';

// Mocks (mocks/MocksScreen) shows these items in the Routes header's More route actions menu, after Import a file.

const collection = { info: { name: 'shop' }, item: [] };
const exportApi = () => makeApi({ admin: adminRoutes({ 'GET /openapi': () => ({ openapi: '3.1.0' }), 'GET /export/postman': () => collection }) });

describe('the Export menu', () => {
  it('T17.H5 exports an OpenAPI document, a Postman collection or the backend archive', async () => {
    const api = exportApi();
    vi.mocked(api.saveExport).mockResolvedValue('/Users/me/shop.json');
    renderWithApi(<ExportMenu backend="/work/shop" name="shop" />, api);
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Postman collection' }));
    await waitFor(() => {
      expect(api.saveExport).toHaveBeenCalledWith('shop.postman_collection', 'json', `${JSON.stringify(collection, null, 2)}\n`);
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved to /Users/me/shop.json.');
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'OpenAPI document' }));
    await waitFor(() => {
      expect(api.saveExport).toHaveBeenCalledWith('shop-openapi', 'json', expect.stringContaining('"openapi": "3.1.0"'));
    });
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Backend archive (.zip)' }));
    await waitFor(() => {
      expect(api.exportSnapshot).toHaveBeenCalledWith('/work/shop');
    });
  });

  it('T17.H5 offers the backend archive to admins only', async () => {
    renderWithApi(
      <RoleProvider role="editor">
        <ExportMenu backend="/work/shop" name="shop" />
      </RoleProvider>,
      exportApi(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getByRole('menuitem', { name: 'Postman collection' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Backend archive (.zip)' })).toBeNull();
  });
});
