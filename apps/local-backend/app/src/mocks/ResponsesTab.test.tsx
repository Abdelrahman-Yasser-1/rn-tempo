import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { Role } from '../api/team';
import type { Definition, EndpointDef, HttpRequest } from '../api/types';
import { ToastProvider } from '../components/Toast';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { MocksScreen } from './MocksScreen';

const checkout: EndpointDef = {
  id: 'post.checkout',
  type: 'static',
  method: 'POST',
  path: '/checkout',
  status: 200,
  body: { ok: true },
  scenarios: {
    card_declined: {
      when: [{ part: 'body', name: '$.card.number', test: 'equals', value: '4000 0000 0000 0002' }],
      status: 402,
      delayMs: 120,
      body: { error: 'card_declined' },
      headers: { 'Retry-After': '0' },
    },
    no_auth: { when: [{ part: 'header', name: 'authorization', test: 'missing' }], status: 401 },
    slow_bank: { delayMs: 4000 },
  },
};

const products: EndpointDef = { id: 'get.products', type: 'crud', method: 'GET', path: '/products', collection: 'products', action: 'list' };

const definition: Definition = {
  name: 'shop',
  collections: [{ name: 'products', fields: [{ name: 'title', type: 'string' }, { name: 'category', type: 'enum', enumValues: ['a', 'b'] }, { name: 'ownerId', type: 'number' }] }],
  endpoints: [checkout, products],
};

function setup({ role = 'owner' }: { role?: Role } = {}) {
  const puts: EndpointDef[] = [];
  const picks: HttpRequest[] = [];
  const resets: string[] = [];
  let current = definition;
  let active: Record<string, string> = {};
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => current,
      'GET /scenarios': () => ({ active, endpoints: (current.endpoints ?? []).map((endpoint) => ({ id: endpoint.id, scenarios: Object.keys(endpoint.scenarios ?? {}) })) }),
      'PUT /scenarios/:id': (request, params) => {
        picks.push(request);
        active = { ...active, [params.id ?? '']: (JSON.parse(request.body ?? '{}') as { name: string }).name };
        return { ok: true, active };
      },
      'DELETE /scenarios/:id': (request, params) => {
        picks.push(request);
        active = Object.fromEntries(Object.entries(active).filter(([key]) => key !== params.id));
        return { ok: true, active };
      },
      'POST /endpoints/:id/rotation/reset': (_request, params) => (resets.push(params.id ?? ''), { ok: true, endpointId: params.id }),
      'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      'GET /data/:collection': () => ({ rows: [{ id: 1, title: 'Lamp', category: 'a', ownerId: 3 }], total: 12, skip: 0, limit: 3 }),
      'PUT /endpoints/:id': (request, params) => {
        const next = JSON.parse(request.body ?? '{}') as EndpointDef;
        puts.push(next);
        current = { ...current, endpoints: (current.endpoints ?? []).map((endpoint) => (endpoint.id === params.id ? next : endpoint)) };
        return { ok: true };
      },
    }),
  });
  renderWithApi(
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <RoleProvider role={role}>
        <MocksScreen backend={RUNNING} />
      </RoleProvider>
    </ToastProvider>,
    api,
  );
  return { puts, picks, resets };
}

const openResponses = async (route?: RegExp) => {
  if (route !== undefined) await userEvent.click(await screen.findByRole('option', { name: route }));
  await userEvent.click(await screen.findByRole('tab', { name: 'Responses' }));
  return screen.findByRole('listbox', { name: 'Scenarios' });
};
const chipNames = (list: HTMLElement) => within(list).getAllByRole('option').map((chip) => chip.getAttribute('aria-label'));
const saveBar = () => screen.getByRole('group', { name: 'Unsaved response changes' });

describe('Mocks route Responses', () => {
  it('AC-M20: Rotation is a segmented control that saves the mode, and Reset rotation calls the engine', async () => {
    const { puts, resets } = setup();
    await openResponses();
    const mode = screen.getByRole('radiogroup', { name: 'Rotation' });
    expect(within(mode).getByRole('radio', { name: 'Matching' })).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Reset rotation' })).toBeNull();
    await userEvent.click(within(mode).getByRole('radio', { name: 'Sequential' }));
    await waitFor(() => { expect(puts).toHaveLength(1); });
    expect(puts[0]).toMatchObject({ id: 'post.checkout', rotation: 'sequential' });
    expect(Object.keys(puts[0]?.scenarios ?? {})).toEqual(['card_declined', 'no_auth', 'slow_bank']);
    expect(await screen.findByText('Each request gets the next scenario, then the first again.')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Reset rotation' }));
    await waitFor(() => { expect(resets).toEqual(['post.checkout']); });
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Rotation' })).getByRole('radio', { name: 'Random' }));
    await waitFor(() => { expect(puts[1]).toMatchObject({ rotation: 'random' }); });
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Rotation' })).getByRole('radio', { name: 'Matching' }));
    await waitFor(() => { expect(puts).toHaveLength(3); });
    expect(puts[2]).not.toHaveProperty('rotation');
  });

  it('AC-M20: a viewer sees the mode but cannot change it', async () => {
    setup({ role: 'viewer' });
    await openResponses();
    expect(within(screen.getByRole('radiogroup', { name: 'Rotation' })).getByRole('radio', { name: 'Sequential' })).toBeDisabled();
  });

  it('AC-M23: UX-9 a chip click only selects; Make live pins it, Stop pinning unpins, and the mode reads as a sentence', async () => {
    const { picks } = setup();
    const chips = await openResponses();
    expect(chipNames(chips)).toEqual(['Normal, 200, Default', 'card_declined, 402 · 120 ms', 'no_auth, 401', 'slow_bank, 200 · 4000 ms']);
    const gets = screen.getByRole('status', { name: 'Your app gets' });
    expect(gets).toHaveTextContent('Your app gets: the first matching scenario');
    await userEvent.click(within(chips).getByRole('option', { name: /^card_declined/ }));
    expect(picks).toHaveLength(0);
    expect(chipNames(chips)[0]).toBe('Normal, 200, Default');
    await userEvent.click(screen.getByRole('button', { name: 'Make live' }));
    await waitFor(() => {
      expect(chipNames(chips)).toContain('card_declined, 402 · 120 ms, Live');
    });
    expect(picks[0]).toMatchObject({ method: 'PUT', path: '/scenarios/post.checkout', body: JSON.stringify({ name: 'card_declined' }) });
    expect(gets).toHaveTextContent('Your app gets: card_declined (pinned)');
    await userEvent.click(within(chips).getByRole('option', { name: /^no_auth/ }));
    expect(picks).toHaveLength(1);
    fireEvent.contextMenu(within(chips).getByRole('option', { name: /^no_auth/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Make live' }));
    await waitFor(() => {
      expect(chipNames(chips)).toContain('no_auth, 401, Live');
    });
    await userEvent.click(screen.getAllByRole('button', { name: 'Stop pinning' })[0] as HTMLElement);
    await waitFor(() => {
      expect(chipNames(chips)[0]).toBe('Normal, 200, Default');
    });
    expect(picks.map((pick) => pick.method)).toEqual(['PUT', 'PUT', 'DELETE']);
  });

  it('AC-D1-36: the selected scenario edits its conditions, status, delay, body and headers, and Save writes them to backend.json', async () => {
    const { puts } = setup();
    const chips = await openResponses();
    await userEvent.click(within(chips).getByRole('option', { name: /^card_declined/ }));
    const panel = screen.getByRole('group', { name: 'Scenario card_declined' });
    expect(within(panel).getByRole('textbox', { name: 'Condition 1 name' })).toHaveValue('$.card.number');
    expect(within(panel).getByRole('combobox', { name: 'Condition 1 part' })).toHaveValue('body');
    expect(within(panel).getByRole('textbox', { name: 'Response body' })).toHaveValue(JSON.stringify({ error: 'card_declined' }, null, 2));
    expect(within(panel).getByRole('textbox', { name: 'Name 1' })).toHaveValue('Retry-After');
    await userEvent.click(within(panel).getByRole('button', { name: '+ Add condition · all rows must match' }));
    await userEvent.selectOptions(within(panel).getByRole('combobox', { name: 'Condition 2 part' }), 'header');
    await userEvent.type(within(panel).getByRole('textbox', { name: 'Condition 2 name' }), 'x-tenant');
    await userEvent.selectOptions(within(panel).getByRole('combobox', { name: 'Condition 2 test' }), 'present');
    expect(within(panel).queryByRole('textbox', { name: 'Condition 2 value' })).toBeNull();
    await userEvent.clear(within(panel).getByRole('textbox', { name: 'Status' }));
    await userEvent.type(within(panel).getByRole('textbox', { name: 'Status' }), '409');
    await userEvent.clear(within(panel).getByRole('textbox', { name: 'Delay in ms' }));
    fireEvent.change(within(panel).getByRole('textbox', { name: 'Response body' }), { target: { value: '{"error":"conflict"}' } });
    await userEvent.click(within(panel).getByRole('button', { name: '+ Add header' }));
    await userEvent.type(within(panel).getByRole('textbox', { name: 'Name 2' }), 'Cache-Control');
    await userEvent.type(within(panel).getByRole('textbox', { name: 'Value 2' }), 'no-store');
    expect(chipNames(chips)[1]).toBe('card_declined, 409');
    await userEvent.click(within(saveBar()).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved the responses of POST /checkout.')).toBeInTheDocument();
    expect(puts).toHaveLength(1);
    expect(puts[0]).toMatchObject({ id: 'post.checkout', status: 200, body: { ok: true } });
    expect(Object.keys(puts[0]?.scenarios ?? {})).toEqual(['card_declined', 'no_auth', 'slow_bank']);
    expect(puts[0]?.scenarios?.card_declined).toEqual({
      when: [
        { part: 'body', name: '$.card.number', test: 'equals', value: '4000 0000 0000 0002' },
        { part: 'header', name: 'x-tenant', test: 'present' },
      ],
      status: 409,
      body: { error: 'conflict' },
      headers: { 'Retry-After': '0', 'Cache-Control': 'no-store' },
    });
    await waitFor(() => {
      expect(screen.queryByRole('group', { name: 'Unsaved response changes' })).toBeNull();
    });
    expect(within(chips).getByRole('option', { name: /^card_declined/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('AC-D1-37: a body that is not JSON or a missing value blocks Save, and Discard drops the edits', async () => {
    setup();
    const chips = await openResponses();
    await userEvent.click(within(chips).getByRole('option', { name: /^card_declined/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Response body' }), { target: { value: '{"error":' } });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Condition 1 test' }), 'contains');
    await userEvent.clear(screen.getByRole('textbox', { name: 'Condition 1 value' }));
    expect(within(saveBar()).getByRole('alert')).toHaveTextContent('card_declined: the body is not valid JSON.');
    expect(within(saveBar()).getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(within(saveBar()).getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('group', { name: 'Unsaved response changes' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Condition 1 value' })).toHaveValue('4000 0000 0000 0002');
  });

  it('AC-D1-38: Add scenario offers the presets, and the new scenario saves with the others', async () => {
    const { puts } = setup();
    const chips = await openResponses();
    await userEvent.click(screen.getByRole('button', { name: '+ Add scenario' }));
    const menu = screen.getByRole('menu', { name: 'Add scenario' });
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Not found · 404',
      'Server error · 500',
      'Unauthorized · 401',
      'Forbidden · 403',
      'Rate limited · 429',
      'Unavailable · 503',
      'Slow · 3000 ms',
      'Blank scenario',
    ]);
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Rate limited · 429/ }));
    expect(within(chips).getByRole('option', { name: 'rateLimited, 429' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/a 4xx or 5xx status sends the backend's error document/)).toBeInTheDocument();
    await userEvent.click(within(saveBar()).getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved the responses of POST /checkout.');
    expect(Object.keys(puts[0]?.scenarios ?? {})).toEqual(['card_declined', 'no_auth', 'slow_bank', 'rateLimited']);
    expect(puts[0]?.scenarios?.rateLimited).toEqual({ status: 429 });
  });

  it('AC-D1-39: ⌥↑ and ⌥↓ reorder the chips, dragging works too, and Save keeps the new order', async () => {
    const { puts } = setup();
    const chips = await openResponses();
    const slow = within(chips).getByRole('option', { name: /^slow_bank/ });
    await userEvent.click(slow);
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(chipNames(chips).slice(1).map((name) => name?.split(',')[0])).toEqual(['card_declined', 'slow_bank', 'no_auth']);
    expect(screen.getByText('slow_bank moved to place 2 of 3.')).toBeInTheDocument();
    expect(within(chips).getByRole('option', { name: /^slow_bank/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(within(chips).getByRole('option', { name: /^card_declined/ })).toHaveFocus();
    const dragged = within(chips).getByRole('option', { name: /^no_auth/ });
    fireEvent.dragStart(dragged, { dataTransfer: { effectAllowed: '' } });
    fireEvent.dragOver(within(chips).getByRole('option', { name: /^card_declined/ }));
    fireEvent.drop(within(chips).getByRole('option', { name: /^card_declined/ }));
    expect(chipNames(chips).slice(1).map((name) => name?.split(',')[0])).toEqual(['no_auth', 'card_declined', 'slow_bank']);
    await userEvent.click(within(saveBar()).getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved the responses of POST /checkout.');
    expect(Object.keys(puts[0]?.scenarios ?? {})).toEqual(['no_auth', 'card_declined', 'slow_bank']);
  });

  it('AC-D1-40: deleting a scenario offers Undo, and a hand-over is saved with its target and count', async () => {
    const { puts } = setup();
    const chips = await openResponses();
    await userEvent.click(within(chips).getByRole('option', { name: /^no_auth/ }));
    // UX-8: no Delete beside the Name input; it lives in the chip's menu (and Del).
    const nameLine = screen.getByRole('textbox', { name: 'Scenario name' }).closest('.mocks-name-line') as HTMLElement;
    expect(within(nameLine).queryByRole('button', { name: /Delete/ })).toBeNull();
    fireEvent.contextMenu(within(chips).getByRole('option', { name: /^no_auth/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(within(chips).queryByRole('option', { name: /^no_auth/ })).toBeNull();
    expect(screen.getByText('Removed the scenario no_auth. Save to keep the change.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(chipNames(chips).slice(1).map((name) => name?.split(',')[0])).toEqual(['card_declined', 'no_auth', 'slow_bank']);
    await userEvent.click(within(chips).getByRole('option', { name: /^card_declined/ }));
    await userEvent.click(screen.getByRole('switch', { name: 'Switch this route after responding' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Then switch to' }), 'slow_bank');
    await userEvent.clear(screen.getByRole('textbox', { name: 'Responses before switching' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Responses before switching' }), '2');
    await userEvent.click(within(saveBar()).getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved the responses of POST /checkout.');
    expect(puts[0]?.scenarios?.card_declined?.then).toEqual({ scenario: 'slow_bank', after: 2 });
    expect(Object.keys(puts[0]?.scenarios ?? {})).toEqual(['card_declined', 'no_auth', 'slow_bank']);
  });

  it('AC-M23: UX-8 the selected scenario has a visible ⋯ menu with Delete, and Undo brings it back', async () => {
    setup();
    const chips = await openResponses();
    await userEvent.click(within(chips).getByRole('option', { name: /^no_auth/ }));
    await userEvent.click(screen.getByRole('button', { name: 'More actions for no_auth' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(within(chips).queryByRole('option', { name: /^no_auth/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(within(chips).getByRole('option', { name: /^no_auth/ })).toBeInTheDocument();
  });

  it('AC-D1-41: a collection route shows its table settings and a preview with current data under Normal', async () => {
    const { puts } = setup();
    const chips = await openResponses(/^GET \/products/);
    expect(chipNames(chips)).toEqual(['Normal, 200, Default']);
    // UX-8: both start closed, so the chips and the editor come first.
    for (const name of ['Table settings', 'Preview with current data']) {
      const summary = screen.getByText(name, { selector: 'summary' });
      expect(summary.closest('details')).not.toHaveAttribute('open');
      await userEvent.click(summary);
    }
    expect(await screen.findByLabelText('Preview with current data')).toHaveTextContent('"products": [');
    expect(screen.getByText('The first 1 of 12 rows, before the backend\'s success wrapper.')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'List shape' }), 'paged');
    expect(screen.getByLabelText('Preview with current data')).toHaveTextContent('"pageSize": 30');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Every text field' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'category' }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Owner field' }), 'ownerId');
    expect(within(saveBar()).getByRole('alert')).toHaveTextContent('an owner field needs sign-in');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Owner field' }), '');
    await userEvent.click(within(saveBar()).getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved the responses of GET /products.');
    expect(puts[0]).toEqual({ ...products, listShape: 'paged', searchFields: ['title'] });
  });

  it('AC-D1-42: a fixed route edits its normal status, headers and body; a viewer reads Responses without changing them', async () => {
    const { puts } = setup();
    await openResponses();
    await userEvent.clear(screen.getByRole('textbox', { name: 'Normal status' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Normal status' }), '202');
    fireEvent.change(screen.getByRole('textbox', { name: 'Normal body' }), { target: { value: '{"queued":true}' } });
    await userEvent.click(screen.getByRole('button', { name: '+ Add header' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Name 1' }), 'Location');
    await userEvent.type(screen.getByRole('textbox', { name: 'Value 1' }), '/orders/1');
    await userEvent.click(within(saveBar()).getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved the responses of POST /checkout.');
    expect(puts[0]).toMatchObject({ status: 202, body: { queued: true }, headers: { Location: '/orders/1' } });
  });

  it('AC-D1-43: a viewer sees the chips and scenarios but cannot add, pick, reorder or save', async () => {
    setup({ role: 'viewer' });
    const chips = await openResponses();
    expect(screen.queryByRole('button', { name: '+ Add scenario' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Make live' })).toBeNull();
    await userEvent.click(within(chips).getByRole('option', { name: /^slow_bank/ }));
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(chipNames(chips).slice(1).map((name) => name?.split(',')[0])).toEqual(['card_declined', 'no_auth', 'slow_bank']);
    expect(screen.queryByRole('button', { name: /^Delete scenario/ })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Scenario name' })).toHaveAttribute('readonly');
    expect(screen.getByText('The normal response, the body set under Normal, with its own status and headers. Only the delay changes.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Unsaved response changes' })).toBeNull();
  });
});
