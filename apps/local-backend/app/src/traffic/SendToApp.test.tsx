import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Role } from '../api/team';
import type { HttpRequest } from '../api/types';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, reply, RUNNING } from '../test/fakeApi';
import { SendToApp } from './SendToApp';

interface Options {
  role?: Role;
  push?: { fcm: boolean; apns: boolean };
  hooks?: unknown[];
  endpoints?: unknown[];
  pushReply?: unknown;
  deliveries?: () => unknown[];
}

function setup(options: Options = {}) {
  const sends: { path: string; body: unknown }[] = [];
  const keep = (request: HttpRequest) => {
    sends.push({ path: request.path, body: JSON.parse(request.body ?? 'null') });
  };
  const onSettings = vi.fn();
  const api = makeApi({
    admin: adminRoutes({
      'GET /push': () => ({ fcm: { configured: options.push?.fcm ?? true, projectId: 'acme' }, apns: { configured: options.push?.apns ?? false }, history: [] }),
      'POST /push/send': (request) => {
        keep(request);
        return options.pushReply ?? { ok: true, status: 200 };
      },
      'GET /webhooks': () => options.hooks ?? [],
      'POST /webhooks/:id/test': (request) => {
        keep(request);
        return reply({ id: 'whd_1', webhookId: 'orders', event: 'webhook.test', status: 'pending', attempt: 0, attempts: [] }, 202);
      },
      'GET /webhook-deliveries': () => options.deliveries?.() ?? [],
      'GET /definition': () => ({ name: 'shop', endpoints: options.endpoints ?? [] }),
      'GET /realtime/:id/clients': () => ({ type: 'websocket', clients: [{ id: 'c1', connectedAt: '2026-12-13T10:00:00.000Z', ipHash: 'ab12', user: 'mona', messagesIn: 0, messagesOut: 0 }] }),
      'POST /realtime/:id/send': (request) => {
        keep(request);
        return { sent: 1 };
      },
    }),
  });
  renderWithApi(
    <RoleProvider role={options.role ?? 'editor'}>
      <SendToApp backend={RUNNING} onSettings={onSettings} />
    </RoleProvider>,
    api,
  );
  return { sends, onSettings };
}

const kind = (name: string) => {
  fireEvent.click(within(screen.getByRole('group', { name: 'Kind' })).getByRole('button', { name }));
};
const sentRows = () => within(screen.getByRole('list', { name: 'Sent' })).getAllByRole('listitem');

describe('SendToApp', () => {
  it('AC-D3-32: sends a push to a device token, lists it with the provider response, and sends it again', async () => {
    const { sends } = setup();
    fireEvent.change(await screen.findByRole('textbox', { name: 'Device token' }), { target: { value: 'fcm-token-123456' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Your order shipped' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Data (JSON)' }), { target: { value: '{ "orderId": "ord_311" }' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send push' }));
    await waitFor(() => {
      expect(sentRows()).toHaveLength(1);
    });
    expect(sends[0]).toEqual({ path: '/push/send', body: { platform: 'fcm', token: 'fcm-token-123456', title: 'Your order shipped', data: { orderId: 'ord_311' } } });
    expect(sentRows()[0]).toHaveTextContent('Your order shipped');
    expect(sentRows()[0]).toHaveTextContent('FCM · 123456 · ● accepted by FCM · 200');
    fireEvent.click(screen.getByRole('button', { name: 'Send Your order shipped again' }));
    await waitFor(() => {
      expect(sentRows()).toHaveLength(2);
    });
    expect(sends).toHaveLength(2);
  });

  it('AC-D3-32: says what is wrong with the data before sending, and lists a refused push as failed', async () => {
    const { sends } = setup({ pushReply: { ok: false, status: 400, reason: 'BadDeviceToken' } });
    fireEvent.change(await screen.findByRole('textbox', { name: 'Device token' }), { target: { value: 'nope' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Data (JSON)' }), { target: { value: '[1]' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send push' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Data must be a JSON object.');
    expect(sends).toHaveLength(0);
    fireEvent.change(screen.getByRole('textbox', { name: 'Data (JSON)' }), { target: { value: '' } });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Body' }), { key: 'Enter', metaKey: true });
    await waitFor(() => {
      expect(sentRows()).toHaveLength(1);
    });
    expect(sentRows()[0]).toHaveTextContent('Silent data push');
    expect(sentRows()[0]).toHaveTextContent('■ refused · 400 · BadDeviceToken');
  });

  it('AC-D3-33: offers Settings when no push provider or webhook is set up', async () => {
    const { onSettings } = setup({ push: { fcm: false, apns: false } });
    expect(await screen.findByText(/No push provider is set up/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send push' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));
    expect(onSettings).toHaveBeenCalledTimes(1);
    kind('Webhook');
    expect(await screen.findByText(/No webhook is saved yet/)).toBeInTheDocument();
    kind('Realtime');
    expect(await screen.findByText(/no WebSocket or server-events endpoint/)).toBeInTheDocument();
  });

  it('AC-D3-34: sends a test event to a saved webhook and follows the delivery to the target response', async () => {
    let delivered = false;
    const { sends } = setup({
      hooks: [{ id: 'orders', url: 'http://localhost:3000/hooks', enabled: true, retries: { max: 2 } }],
      deliveries: () => [
        delivered
          ? { id: 'whd_1', webhookId: 'orders', event: 'webhook.test', status: 'success', attempt: 1, attempts: [{ n: 1, ms: 41, code: 200 }] }
          : { id: 'whd_1', webhookId: 'orders', event: 'webhook.test', status: 'pending', attempt: 1, attempts: [{ n: 1, ms: 9, code: 500 }] },
      ],
    });
    kind('Webhook');
    expect(await screen.findByRole('combobox', { name: 'To' })).toHaveDisplayValue('orders · http://localhost:3000/hooks');
    fireEvent.click(screen.getByRole('button', { name: 'Send test event' }));
    await waitFor(() => {
      expect(sentRows()[0]).toHaveTextContent('▲ 500 · 9 ms · retrying 1 of 3');
    });
    expect(sends[0]?.path).toBe('/webhooks/orders/test');
    expect(sentRows()[0]).toHaveTextContent('webhook.test');
    delivered = true;
    await waitFor(
      () => {
        expect(sentRows()[0]).toHaveTextContent('● 200 · 41 ms');
      },
      { timeout: 4000 },
    );
  });

  it('AC-D3-35: sends a realtime message on a live endpoint to everyone or to one connected client', async () => {
    const { sends } = setup({
      endpoints: [
        { id: 'GET /ws/cart', method: 'GET', path: '/ws/cart', type: 'websocket' },
        { id: 'POST /graphql', method: 'POST', path: '/graphql', type: 'graphql' },
      ],
    });
    kind('Realtime');
    const endpoint = await screen.findByRole('combobox', { name: 'Endpoint' });
    expect(within(endpoint).getAllByRole('option').map((option) => option.textContent)).toEqual(['WebSocket · /ws/cart']);
    const to = screen.getByRole('combobox', { name: 'Send to' });
    await within(to).findByRole('option', { name: 'c1 · mona' });
    fireEvent.change(to, { target: { value: 'c1' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Event name (optional)' }), { target: { value: 'cart.updated' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Write the message to send.');
    fireEvent.change(screen.getByRole('textbox', { name: 'Message (text or JSON)' }), { target: { value: '{"qty":2}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => {
      expect(sentRows()).toHaveLength(1);
    });
    expect(sends[0]).toEqual({ path: '/realtime/GET%20%2Fws%2Fcart/send', body: { data: { qty: 2 }, event: 'cart.updated', clientId: 'c1' } });
    expect(sentRows()[0]).toHaveTextContent('cart.updated');
    expect(sentRows()[0]).toHaveTextContent('/ws/cart · c1 · ● sent to 1');
  });

  it('AC-D3-36: a viewer sees the targets but cannot send', async () => {
    setup({ role: 'viewer' });
    expect(await screen.findByRole('textbox', { name: 'Device token' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send push' })).toBeNull();
    expect(screen.getByText('Sending needs the editor role on this backend.')).toBeInTheDocument();
  });
});
