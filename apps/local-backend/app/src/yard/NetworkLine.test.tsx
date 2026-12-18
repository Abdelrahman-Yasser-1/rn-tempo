import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, expect, it } from 'vitest';

import type { CertInfo } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';
import { NetworkLine } from './NetworkLine';

const setup = (listenOnNetwork: boolean | undefined, cert: Partial<CertInfo> = {}) =>
  makeApi({
    admin: adminRoutes({ 'GET /definition': () => ({ name: 'shop', ...(listenOnNetwork === undefined ? {} : { listenOnNetwork }) }) }),
    certInfo: vi.fn(() => Promise.resolve({ hasCert: true, hasCa: true, lan: '192.168.1.20', missingAddresses: [], ...cert })),
  });

describe('the backend card network line (T17.M2, M12)', () => {
  it('AC-M2: says "Reachable on your network at <LAN>" while the switch is on, and "This Mac only" while it is off', async () => {
    const { unmount } = renderWithApi(<NetworkLine backend={RUNNING} />, setup(true));
    expect(await screen.findByText('Reachable on your network at 192.168.1.20')).toBeInTheDocument();
    unmount();
    renderWithApi(<NetworkLine backend={RUNNING} />, setup(false));
    expect(await screen.findByText('This Mac only')).toBeInTheDocument();
  });

  it('AC-M2: a backend that is not running shows nothing', () => {
    const { container } = renderWithApi(<NetworkLine backend={STOPPED} />, setup(true));
    expect(container).toBeEmptyDOMElement();
  });

  it('AC-M12: a certificate missing the network address adds a warning that opens Settings', async () => {
    const onSettings = vi.fn();
    renderWithApi(<NetworkLine backend={{ ...RUNNING, scheme: 'https' }} onSettings={onSettings} />, setup(true, { missingAddresses: ['192.168.1.20'] }));
    const warning = await screen.findByRole('status');
    expect(warning).toHaveTextContent('Network address changed.');
    await userEvent.click(screen.getByRole('button', { name: 'Make a new certificate in Settings' }));
    await waitFor(() => {
      expect(onSettings).toHaveBeenCalledTimes(1);
    });
  });
});
