import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { Role } from '../api/team';
import type { HttpRequest } from '../api/types';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, reply, RUNNING } from '../test/fakeApi';

import { SettingsPage } from './SettingsPage';

/** Made-up values: the fake engine hands them out the way the real one hands out a signing secret. */
const FAKE_SECRET = 'whsec_test_not_a_real_secret';
const FAKE_ROTATED = 'whsec_test_rotated_not_real';

const definition = {
  name: 'shop',
  port: 8556,
  https: true,
  endpoints: [{ id: 'inbox.stripe', type: 'inbox', method: 'ANY', path: '/hooks/stripe' }],
  basePath: '/v1',
};
const hook = { id: 'orders', url: 'http://localhost:3000/…', events: ['products.created'], enabled: true, retries: { max: 3, backoff: 'exponential', baseMs: 1000 }, secretConfigured: true };
const full = { ...hook, url: 'http://localhost:3000/hooks', headers: { 'X-Team': 'mobile' }, body: { kind: '{{event.name}}' } };
const push = {
  fcm: { configured: false },
  apns: { configured: true, keyId: 'ABC123DEFG', teamId: 'TEAM123456', bundleId: 'dev.acme.shop' },
  history: [{ id: 1, at: '2026-12-13T10:00:00.000Z', platform: 'apns', token: '…a1b2', status: 410, ok: false, reason: 'Unregistered' }],
};

function setup({ role = 'owner', addressChanged = false }: { role?: Role; addressChanged?: boolean } = {}) {
  const calls: HttpRequest[] = [];
  const log = (request: HttpRequest) => calls.push(request);
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => definition,
      'GET /stats': () => ({}),
      'GET /push': () => push,
      'PUT /push/:platform': (request) => (log(request), push),
      'DELETE /push/:platform': (request) => (log(request), push),
      'POST /push/send': (request) => (log(request), { ok: false, status: 410, reason: 'Unregistered' }),
      'GET /webhooks': () => [hook],
      'GET /webhooks/:id/full': () => full,
      'POST /webhooks': (request) => (log(request), reply({ webhook: {}, secret: FAKE_SECRET }, 201)),
      'PUT /webhooks/:id': (request) => (log(request), addressChanged ? { ...hook, secret: FAKE_ROTATED } : hook),
      'DELETE /webhooks/:id': (request) => (log(request), { ok: true }),
      'POST /webhooks/:id/test': (request) => (log(request), reply({}, 202)),
      'POST /webhooks/:id/rotate-secret': (request) => (log(request), { secret: FAKE_ROTATED }),
      'GET /webhook-deliveries': () => [{ id: 'whd_1', webhookId: 'orders', event: 'products.created', status: 'pending', attempt: 2, nextAt: '2026-12-13T10:05:00.000Z', attempts: [{ n: 1, ms: 5, code: 500 }, { n: 2, ms: 3, error: 'timeout' }] }],
      'POST /webhook-deliveries/:id/redeliver': (request) => (log(request), reply({}, 202)),
    }),
  });
  renderWithApi(
    <RoleProvider role={role}>
      <SettingsPage backend={RUNNING} onOpen={vi.fn()} request={{ section: 'push', seq: 1 }} />
    </RoleProvider>,
    api,
  );
  return { calls };
}
const section = () => screen.getByRole('region', { name: 'Push and webhooks' });
const sent = (calls: HttpRequest[]) => calls.map((request) => `${request.method} ${request.path}`);
const body = (request: HttpRequest | undefined) => JSON.parse(request?.body ?? '{}') as Record<string, unknown>;

describe('Push and webhooks (T17.D4, S5)', () => {
  it('AC-D4-19: shows each push key only as its ids, adds one at once and asks before removing one', async () => {
    const { calls } = setup();
    expect(await within(section()).findByText('Key ABC123DEFG · team TEAM123456 · dev.acme.shop')).toHaveAccessibleName('APNs status');
    expect(within(section()).getByLabelText('FCM status')).toHaveTextContent('Not set: push to Android is off.');
    await userEvent.click(within(section()).getByRole('button', { name: 'Add service account…' }));
    const form = within(section()).getByRole('form', { name: 'FCM service account' });
    await userEvent.type(within(form).getByLabelText('Service account JSON'), 'fake service account');
    await userEvent.click(within(form).getByRole('button', { name: 'Save service account' }));
    await waitFor(() => {
      expect(sent(calls)).toEqual(['PUT /push/fcm']);
    });
    expect(body(calls[0])).toEqual({ serviceAccount: 'fake service account' });
    expect(within(section()).queryByRole('form', { name: 'FCM service account' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).toBeNull();

    await userEvent.click(within(section()).getByRole('button', { name: 'Remove APNs key…' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Remove the APNs key?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(sent(calls)).toEqual(['PUT /push/fcm']);
    await userEvent.click(within(section()).getByRole('button', { name: 'Remove APNs key…' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }));
    await waitFor(() => {
      expect(sent(calls)).toEqual(['PUT /push/fcm', 'DELETE /push/apns']);
    });
  });

  it('AC-D4-19: sends a test push, shows the provider response and lists the history', async () => {
    const { calls } = setup();
    const form = await within(section()).findByRole('form', { name: 'Send a test push' });
    await userEvent.selectOptions(within(form).getByLabelText('Platform'), 'apns');
    await userEvent.type(within(form).getByLabelText('Device token'), 'device-token-1');
    await userEvent.type(within(form).getByLabelText('Data (JSON)'), '"just text"');
    await userEvent.click(within(form).getByRole('button', { name: 'Send test push' }));
    expect(await within(section()).findByText('Data must be a JSON object.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    await userEvent.clear(within(form).getByLabelText('Data (JSON)'));
    await userEvent.click(within(form).getByRole('button', { name: 'Send test push' }));
    expect(await within(section()).findByRole('status', { name: 'Push result' })).toHaveTextContent('Refused: status 410, Unregistered');
    expect(body(calls[0])).toEqual({ platform: 'apns', token: 'device-token-1', sandbox: true });
    expect(within(section()).getByRole('table', { name: 'Push history' })).toHaveTextContent('410 Unregistered');
  });

  it('AC-D4-20: adds a target at once and shows its signing secret once', async () => {
    const { calls } = setup();
    const targets = await within(section()).findByRole('table', { name: 'Webhook targets' });
    expect(targets).toHaveTextContent('3 retries: 1 s, 2 s, 4 s');
    expect(targets).toHaveTextContent('signed · secret set');
    await userEvent.click(within(section()).getByRole('button', { name: 'Add target' }));
    const form = within(section()).getByRole('form', { name: 'New target' });
    await userEvent.type(within(form).getByLabelText('Id'), 'Bad Id');
    await userEvent.type(within(form).getByLabelText('URL'), 'http://localhost:4000/hooks');
    await userEvent.click(within(form).getByRole('button', { name: 'Save target' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('An id starts with a lowercase letter');
    expect(calls).toHaveLength(0);
    await userEvent.clear(within(form).getByLabelText('Id'));
    await userEvent.type(within(form).getByLabelText('Id'), 'audit');
    await userEvent.clear(within(form).getByLabelText('Retries'));
    await userEvent.type(within(form).getByLabelText('Retries'), '5');
    await userEvent.click(within(form).getByRole('button', { name: 'Save target' }));
    const shown = await within(section()).findByRole('status', { name: 'New signing secret' });
    expect(shown).toHaveTextContent(FAKE_SECRET);
    expect(body(calls[0])).toEqual({ id: 'audit', url: 'http://localhost:4000/hooks', events: ['products.created'], enabled: true, retries: { max: 5, backoff: 'exponential', baseMs: 1000 } });
    await userEvent.click(within(shown).getByRole('button', { name: 'Done' }));
    expect(section()).not.toHaveTextContent(FAKE_SECRET);
  });

  it('AC-D4-20: edits a target read in full, keeping its body template, and shows the new secret when its address changed', async () => {
    const { calls } = setup({ addressChanged: true });
    await userEvent.click(await within(section()).findByRole('button', { name: 'Edit orders' }));
    const form = await within(section()).findByRole('form', { name: 'Edit orders' });
    expect(within(form).getByLabelText('Id')).toBeDisabled();
    expect(within(form).getByLabelText('URL')).toHaveValue('http://localhost:3000/hooks');
    await userEvent.clear(within(form).getByLabelText('URL'));
    await userEvent.type(within(form).getByLabelText('URL'), 'http://localhost:3001/hooks');
    await userEvent.click(within(form).getByRole('switch', { name: 'Send events' }));
    await userEvent.click(within(form).getByRole('button', { name: 'Save target' }));
    expect(await within(section()).findByRole('status', { name: 'New signing secret' })).toHaveTextContent('The address or body changed, so the old secret stopped working.');
    expect(sent(calls)).toEqual(['PUT /webhooks/orders']);
    expect(body(calls[0])).toMatchObject({ url: 'http://localhost:3001/hooks', enabled: false, headers: { 'X-Team': 'mobile' }, body: { kind: '{{event.name}}' } });
  });

  it('AC-D4-20: sends a test, and asks before rotating a secret or deleting a target', async () => {
    const { calls } = setup();
    await userEvent.click(await within(section()).findByRole('button', { name: 'Send test to orders' }));
    expect(await within(section()).findByText('Sent a webhook.test event to orders. It shows under Deliveries.')).toBeInTheDocument();
    await userEvent.click(within(section()).getByRole('button', { name: 'Rotate the secret of orders…' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Make a new secret for orders?' })).getByRole('button', { name: 'Make a new secret' }));
    expect(await within(section()).findByRole('status', { name: 'New signing secret' })).toHaveTextContent(FAKE_ROTATED);
    await userEvent.click(within(section()).getByRole('button', { name: 'Delete orders…' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete the target orders?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(sent(calls)).toEqual(['POST /webhooks/orders/test', 'POST /webhooks/orders/rotate-secret']);
    await userEvent.click(within(section()).getByRole('button', { name: 'Delete orders…' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete target' }));
    await waitFor(() => {
      expect(sent(calls)).toContain('DELETE /webhooks/orders');
    });
  });

  it('AC-D4-21: lists each delivery with its attempts and next try, redelivers one, and gives the capture inbox address', async () => {
    const { calls } = setup();
    const deliveries = await within(section()).findByRole('table', { name: 'Deliveries' });
    expect(deliveries).toHaveTextContent('pending');
    expect(deliveries).toHaveTextContent('500, timeout');
    expect(deliveries).toHaveTextContent('next try');
    await userEvent.click(within(deliveries).getByRole('button', { name: 'Redeliver whd_1' }));
    await waitFor(() => {
      expect(sent(calls)).toEqual(['POST /webhook-deliveries/whd_1/redeliver']);
    });
    expect(within(section()).getByLabelText('Address of inbox.stripe')).toHaveValue('https://localhost:8556/v1/hooks/stripe');
    expect(within(section()).getByRole('button', { name: 'Copy https://localhost:8556/v1/hooks/stripe' })).toBeInTheDocument();
  });

  it('AC-D4-21: a role below admin sees no push keys and the targets read-only', async () => {
    setup({ role: 'editor' });
    expect(await within(section()).findByRole('button', { name: 'Send test to orders' })).toBeDisabled();
    expect(section()).toHaveTextContent('Push keys are shown to admins only.');
    expect(within(section()).getByRole('button', { name: 'Add target' })).toBeDisabled();
    expect(within(section()).queryByLabelText('APNs status')).toBeNull();
  });
});
