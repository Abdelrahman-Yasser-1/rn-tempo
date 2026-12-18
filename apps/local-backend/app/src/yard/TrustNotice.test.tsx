import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { HttpRequest } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { TrustNotice } from './TrustNotice';

function trustApi(initial: { required: boolean; trusted: boolean; handlers: number }) {
  const state = { path: '/work/shop', ...initial };
  const puts: HttpRequest[] = [];
  const admin = adminRoutes({
    'GET /trust': () => state,
    'PUT /trust': (request) => (puts.push(request), Object.assign(state, JSON.parse(request.body ?? '{}') as { trusted: boolean })),
  });
  return { api: makeApi({ admin }), puts, admin };
}

describe('the folder trust banner (T17.M1)', () => {
  it('AC-M1: asks to trust a folder that runs handlers, and Trust folder sends PUT trusted: true', async () => {
    const { api, puts } = trustApi({ required: true, trusted: false, handlers: 2 });
    renderWithApi(<TrustNotice backend={RUNNING} owner />, api);
    const banner = await screen.findByRole('status', { name: 'Folder trust' });
    expect(banner).toHaveTextContent('This folder runs code from handlers/. Trust it to run handlers.');
    expect(within(banner).getByRole('button', { name: 'Learn more' })).toBeInTheDocument();
    await userEvent.click(within(banner).getByRole('button', { name: 'Trust folder' }));
    expect(puts.map((request) => request.body)).toEqual(['{"trusted":true}']);
    await waitFor(() => {
      expect(screen.queryByRole('status', { name: 'Folder trust' })).toBeNull();
    });
  });

  it('AC-M1: shows nothing when trusted, when no handler exists, when trust is not required, or below owner', async () => {
    for (const state of [
      { required: true, trusted: true, handlers: 2 },
      { required: true, trusted: false, handlers: 0 },
      { required: false, trusted: false, handlers: 3 },
    ]) {
      const { api, admin } = trustApi(state);
      const { unmount } = renderWithApi(<TrustNotice backend={RUNNING} owner />, api);
      await waitFor(() => {
        expect(admin).toHaveBeenCalled();
      });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(screen.queryByRole('status', { name: 'Folder trust' })).toBeNull();
      unmount();
    }
    const { api, admin } = trustApi({ required: true, trusted: false, handlers: 2 });
    renderWithApi(<TrustNotice backend={RUNNING} owner={false} />, api);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(admin).not.toHaveBeenCalled();
    expect(screen.queryByRole('status', { name: 'Folder trust' })).toBeNull();
  });
});
