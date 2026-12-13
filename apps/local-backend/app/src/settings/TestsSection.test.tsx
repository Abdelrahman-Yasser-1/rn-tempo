import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ApiKeyInfo, TeamApi } from '../api/team';
import type { HttpRequest } from '../api/types';
import { adminRoutes, makeApi, renderWithApi, RUNNING, STOPPED } from '../test/fakeApi';

import { expectationsOf, type ExpectationRow } from './expectations';
import { TestsSection } from './TestsSection';

const report = {
  ok: false,
  results: [
    { name: 'POST /v1/login', ok: true, expected: 'POST /v1/login, at least once', found: 1, requestIds: [4], nearMisses: [], message: 'ok' },
    { name: 'POST /v1/checkout', ok: false, expected: 'POST /v1/checkout with a matching body, exactly 1 time', found: 0, requestIds: [], nearMisses: [{ id: 7, method: 'POST', url: '/v1/checkout', reason: 'body.cartId was "c2", expected "c1"' }], message: 'expected exactly 1, saw 0' },
  ],
};

function setup({ team = null, canEdit = true, backend = RUNNING }: { team?: TeamApi | null; canEdit?: boolean; backend?: typeof RUNNING } = {}) {
  const checks: HttpRequest[] = [];
  const api = makeApi({
    team,
    admin: adminRoutes({ 'POST /requests/check': (request) => (checks.push(request), report) }),
  });
  const onSimulate = vi.fn();
  renderWithApi(<TestsSection backend={backend} canEdit={canEdit} onSimulate={onSimulate} />, api);
  return { api, checks, onSimulate };
}
const sent = (request: HttpRequest | undefined) => JSON.parse(request?.body ?? '{}') as { expectations: Record<string, unknown>[] };

const key = (over: Partial<ApiKeyInfo>): ApiKeyInfo => ({ id: 1, name: 'github-actions', scope: 'sessions', prefix: 'tlb_abcd', createdBy: 'me', createdAt: '2026-12-01T00:00:00Z', lastUsedAt: null, revokedAt: null, ...over });
function team(keys: ApiKeyInfo[]) {
  return {
    apiKeys: vi.fn(() => Promise.resolve(keys)),
    createApiKey: vi.fn(() => Promise.resolve({ key: 'test.ci.key.for.shop', record: key({ id: 9, name: 'nightly' }) })),
    revokeApiKey: vi.fn(() => Promise.resolve()),
  } as unknown as TeamApi;
}

describe('Settings, Automated tests (T17.D4, S6)', () => {
  it('AC-D4-35: checks expected requests against the request log and shows what was seen, with near misses', async () => {
    const { checks } = setup();
    const table = screen.getByRole('table', { name: 'Expected requests' });
    const check = screen.getByRole('button', { name: 'Check requests' });
    expect(check).toBeDisabled();
    await userEvent.selectOptions(within(table).getByLabelText('Method of expected request 1'), 'POST');
    await userEvent.type(within(table).getByLabelText('Path of expected request 1'), '/v1/login');
    await userEvent.click(screen.getByRole('button', { name: '+ Add expectation' }));
    await userEvent.selectOptions(within(table).getByLabelText('Method of expected request 2'), 'POST');
    await userEvent.type(within(table).getByLabelText('Path of expected request 2'), 'v1/checkout');
    expect(screen.getByText('Expected request 2: a path starts with /.')).toBeInTheDocument();
    expect(check).toBeDisabled();
    await userEvent.clear(within(table).getByLabelText('Path of expected request 2'));
    await userEvent.type(within(table).getByLabelText('Path of expected request 2'), '/v1/checkout?step=pay');
    await userEvent.selectOptions(within(table).getByLabelText('How many of expected request 2'), 'exactly');
    await userEvent.click(within(table).getByLabelText('Body of expected request 2'));
    await userEvent.paste('{"cartId": "c1"}');
    await userEvent.click(check);
    const result = await screen.findByLabelText('Check result');
    expect(sent(checks[0]).expectations).toEqual([
      { method: 'POST', path: '/v1/login' },
      { method: 'POST', path: '/v1/checkout', query: { step: 'pay' }, body: { cartId: 'c1' }, count: 1 },
    ]);
    expect(within(result).getByRole('status')).toHaveTextContent('1 of 2 expected requests failed.');
    expect(within(result).getByText(/body\.cartId was "c2", expected "c1"/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Count from now' }));
    expect(screen.queryByLabelText('Check result')).toBeNull();
    await userEvent.click(check);
    await waitFor(() => {
      expect(checks).toHaveLength(2);
    });
    expect(sent(checks[1]).expectations[0]).toHaveProperty('since');
    expect(screen.getByRole('button', { name: 'Count every logged request' })).toBeInTheDocument();
  });

  it('AC-D4-36: saves the expectations as a file for the CLI, shows the CI line and the frozen x-tempo- headers, and opens Simulate', async () => {
    const { api, onSimulate } = setup({ backend: STOPPED });
    expect(screen.getByText('Start shop to check its requests.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Path of expected request 1'), '/v1/login');
    expect(screen.getByRole('button', { name: 'Check requests' })).toBeDisabled();
    vi.mocked(api.saveExport).mockResolvedValue('/tmp/expectations.json');
    await userEvent.click(screen.getByRole('button', { name: 'Save as file…' }));
    expect(api.saveExport).toHaveBeenCalledWith('expectations', 'json', '[\n  {\n    "path": "/v1/login"\n  }\n]\n');
    expect(await screen.findByText('Saved to /tmp/expectations.json.')).toBeInTheDocument();
    expect(screen.getByText('mockyard-engine expect /work/shop --file expectations.json')).toBeInTheDocument();
    for (const name of ['x-tempo-test-mode: 1', 'x-tempo-test-delays: 1', 'x-tempo-test-faults: 1', 'x-tempo-scenario: name']) expect(screen.getByText(name)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'CI session keys' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Open Simulate' }));
    expect(onSimulate).toHaveBeenCalled();
  });

  it('AC-D4-37: on a team server, lists CI session keys, shows a new one once, and revoking asks first', async () => {
    const fake = team([key({}), key({ id: 2, name: 'tools', scope: 'admin' }), key({ id: 3, name: 'old', revokedAt: '2026-12-02T00:00:00Z' })]);
    setup({ team: fake });
    const keys = await screen.findByRole('table', { name: 'CI session keys' });
    expect(within(keys).getAllByRole('row').map((row) => row.textContent)).toEqual(['NameKeyLast usedRevoke', 'github-actionstlb_abcd…NeverRevoke…']);
    await userEvent.type(screen.getByLabelText('Key name'), 'nightly{Enter}');
    expect(fake.createApiKey).toHaveBeenCalledWith('/work/shop', { name: 'nightly', scope: 'sessions' });
    const made = await screen.findByRole('group', { name: 'New CI key' });
    expect(made).toHaveTextContent('test.ci.key.for.shop');
    await userEvent.click(within(made).getByRole('button', { name: 'I copied it' }));
    expect(screen.queryByText('test.ci.key.for.shop')).toBeNull();
    await userEvent.click(within(keys).getByRole('button', { name: 'Revoke github-actions' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Revoke github-actions?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(fake.revokeApiKey).not.toHaveBeenCalled();
    await userEvent.click(within(keys).getByRole('button', { name: 'Revoke github-actions' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Revoke' }));
    expect(fake.revokeApiKey).toHaveBeenCalledWith('/work/shop', 1);
    expect(screen.getByText(/\/b\/%2Fwork%2Fshop\/__sessions/)).toBeInTheDocument();
  });

  it('AC-D4-37: a role below admin can check requests but not see or make CI session keys', async () => {
    const fake = team([key({})]);
    setup({ team: fake, canEdit: false });
    expect(screen.getByText('Admins make and revoke CI session keys.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Key name')).toBeNull();
    expect(fake.apiKeys).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Path of expected request 1'), '/v1/login');
    expect(screen.getByRole('button', { name: 'Check requests' })).toBeEnabled();
  });

  it('AC-D4-38: turns rows into the expectations the engine takes, leaving empty rows out', () => {
    const row = (over: Partial<ExpectationRow>): ExpectationRow => ({ key: 'k', method: '', path: '/a', times: 'any', count: '2', body: '', ...over });
    expect(expectationsOf([row({ path: '' }), row({ times: 'never' }), row({ times: 'atLeast' }), row({ times: 'atMost', method: 'WS' })], '2026-12-13T10:00:00.000Z')).toEqual([
      { path: '/a', count: 0, since: '2026-12-13T10:00:00.000Z' },
      { path: '/a', count: { min: 2 }, since: '2026-12-13T10:00:00.000Z' },
      { method: 'WS', path: '/a', count: { max: 2 }, since: '2026-12-13T10:00:00.000Z' },
    ]);
  });
});
