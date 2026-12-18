import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WEB_CAPABILITIES } from '../api/client';
import { ToastProvider } from '../components/Toast';
import { makeApi, renderWithApi, STOPPED } from '../test/fakeApi';
import { NewBackendDialog } from './NewBackendDialog';

const dialog = (createBackend: () => Promise<unknown>) => {
  const onCreated = vi.fn();
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <NewBackendDialog onClose={vi.fn()} onCreated={onCreated} />
    </ToastProvider>,
    makeApi({ capabilities: WEB_CAPABILITIES, createBackend: createBackend as never }),
  );
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Shop' } });
  fireEvent.click(screen.getByRole('button', { name: /^Create/ }));
  return onCreated;
};

it('AC-M23: UX-4 says so when the new backend got another port', async () => {
  const onCreated = dialog(() => Promise.resolve({ ...STOPPED, name: 'Shop', portChange: { requested: 8443, assigned: 8444, reason: 'x' } }));
  expect(await screen.findByText('Port 8443 was taken, so Shop uses 8444.')).toBeInTheDocument();
  await waitFor(() => { expect(onCreated).toHaveBeenCalled(); });
});

it('AC-M23: UX-4 says nothing when the port was free', async () => {
  const onCreated = dialog(() => Promise.resolve({ ...STOPPED, name: 'Shop', portChange: null }));
  await waitFor(() => { expect(onCreated).toHaveBeenCalled(); });
  expect(screen.queryByText(/was taken/)).toBeNull();
});
