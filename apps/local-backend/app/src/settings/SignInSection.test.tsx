import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { Role, TeamApi } from '../api/team';
import type { HttpRequest } from '../api/types';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';

import { SettingsPage } from './SettingsPage';

/** A made-up value: the fake engine hands it out the way the real one hands out a new client secret. */
const FAKE_SECRET = 'cs_test_not_a_real_secret';

const definition = {
  name: 'shop',
  port: 8556,
  https: true,
  auth: { accessTtlMin: 30, refreshTtlDays: 30 },
  media: { maxBytes: 104_857_600 },
  endpoints: [],
  oauth: { enabled: true, provider: 'apple', clients: [{ clientId: 'ios-app', name: 'iOS app', redirectUris: ['acme://oauth/callback'] }] },
};
const endpoints = {
  issuer: 'https://localhost:8556/oauth',
  authorizationEndpoint: 'https://localhost:8556/oauth/authorize',
  tokenEndpoint: 'https://localhost:8556/oauth/token',
  userinfoEndpoint: 'https://localhost:8556/oauth/userinfo',
  jwksUri: 'https://localhost:8556/oauth/jwks',
  discovery: 'https://localhost:8556/.well-known/openid-configuration',
};

function setup({ role = 'owner', secretConfigured = false, team = false }: { role?: Role; secretConfigured?: boolean; team?: boolean } = {}) {
  const puts: HttpRequest[] = [];
  const secrets: HttpRequest[] = [];
  const api = makeApi({
    // Only whether there is a team server matters to this section.
    team: team ? ({} as TeamApi) : null,
    admin: adminRoutes({
      'GET /definition': () => definition,
      'PUT /definition': (request) => (puts.push(request), JSON.parse(request.body ?? '{}') as unknown),
      'GET /stats': () => ({}),
      'GET /oauth': () => ({ enabled: true, provider: 'apple', clients: [{ clientId: 'ios-app', name: 'iOS app', redirectUris: ['acme://oauth/callback'], secretConfigured }], endpoints }),
      'POST /oauth/clients/:clientId/secret': (request, params) => (secrets.push(request), { clientId: params.clientId, secret: FAKE_SECRET }),
      'DELETE /oauth/clients/:clientId/secret': (request) => (secrets.push(request), { ok: true }),
    }),
  });
  renderWithApi(
    <RoleProvider role={role}>
      <SettingsPage backend={RUNNING} onOpen={vi.fn()} request={{ section: 'signin', seq: 1 }} />
    </RoleProvider>,
    api,
  );
  return { puts, secrets };
}
const section = () => screen.getByRole('region', { name: 'Sign-in and OAuth' });
const bar = () => screen.queryByRole('region', { name: 'Unsaved changes' });
const body = (request: HttpRequest | undefined) => JSON.parse(request?.body ?? '{}') as Record<string, unknown>;

describe('Sign-in and OAuth (T17.D4, S4)', () => {
  it('AC-D4-16: the OAuth mock, its look and its clients go to the save bar and save in one write with the tokens', async () => {
    const { puts } = setup();
    const mock = await within(section()).findByRole('switch', { name: 'OAuth mock' });
    expect(mock).toBeChecked();
    expect(within(section()).getByLabelText('Look like')).toHaveValue('apple');
    expect(within(section()).getByRole('group', { name: 'Client 1' })).toBeInTheDocument();
    expect(within(section()).queryByRole('button', { name: /^Save/ })).toBeNull();

    await userEvent.selectOptions(within(section()).getByLabelText('Look like'), 'google');
    await userEvent.click(within(section()).getByRole('button', { name: 'Add client' }));
    const added = within(section()).getByRole('group', { name: 'Client 2' });
    await userEvent.type(within(added).getByRole('textbox', { name: 'Client id' }), 'web');
    await userEvent.type(within(added).getByLabelText('Redirect URI 1 of web'), 'http://localhost:5173/cb');
    expect(within(added).getByText('Save to make a client secret for web, if your app needs one.')).toBeInTheDocument();
    const access = within(section()).getByLabelText('Access token lifetime');
    await userEvent.clear(access);
    await userEvent.type(access, '60');
    expect(bar()).toHaveTextContent('3 unsaved changes');
    expect(bar()).toHaveTextContent('OAuth look, OAuth clients, access token lifetime');
    await userEvent.click(within(bar() as HTMLElement).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(puts[0]?.path).toBe('/definition');
    expect(body(puts[0])).toMatchObject({
      auth: { accessTtlMin: 60 },
      oauth: { enabled: true, provider: 'google', clients: [{ clientId: 'ios-app', name: 'iOS app', redirectUris: ['acme://oauth/callback'] }, { clientId: 'web', redirectUris: ['http://localhost:5173/cb'] }] },
    });
  });

  it('AC-D4-16: a redirect URI the engine refuses blocks the save and says why', async () => {
    setup();
    const client = await within(section()).findByRole('group', { name: 'Client 1' });
    await userEvent.click(within(client).getByRole('button', { name: 'Add redirect URI' }));
    await userEvent.type(within(client).getByLabelText('Redirect URI 2 of ios-app'), 'https://app.test/cb#done');
    expect(within(section()).getByText(/https:\/\/app\.test\/cb#done is not a redirect URI/)).toBeInTheDocument();
    expect(within(client).getByLabelText('Redirect URI 2 of ios-app')).toHaveAttribute('aria-invalid', 'true');
    expect(within(bar() as HTMLElement).getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(within(client).getByRole('button', { name: 'Remove https://app.test/cb#done from ios-app' }));
    expect(bar()).toBeNull();
  });

  it('AC-D4-16: shows the addresses to paste with Copy, the app-auth config, and who can issue tokens', async () => {
    setup();
    const list = await within(section()).findByLabelText('OAuth addresses');
    expect(list).toHaveTextContent('Token endpointhttps://localhost:8556/oauth/token');
    // UX-14: the button says Copy; its name says which address, so six of them fit on one line each.
    const discovery = within(list).getByRole('button', { name: 'Copy Discovery' });
    expect(discovery).toHaveTextContent(/^Copy$/);
    expect(within(section()).getByLabelText('react-native-app-auth config')).toHaveTextContent("redirectUrl: 'acme://oauth/callback'");
    expect(within(section()).getByText(/Issuer https:\/\/localhost:8556\/oauth\./)).toBeInTheDocument();
    expect(within(section()).getByRole('group', { name: 'Who can issue tokens' })).toHaveTextContent('Anyone who opens this backend in the app can also issue a token for an app user.');
  });

  it('AC-D4-17: makes a client secret at once and shows it once; Done hides it for good', async () => {
    const { secrets, puts } = setup();
    const client = await within(section()).findByRole('group', { name: 'Client 1' });
    await userEvent.click(await within(client).findByRole('button', { name: 'Make a client secret for ios-app' }));
    expect(secrets.map((request) => `${request.method} ${request.path}`)).toEqual(['POST /oauth/clients/ios-app/secret']);
    const shown = await within(section()).findByRole('status', { name: 'New client secret' });
    expect(shown).toHaveTextContent(FAKE_SECRET);
    expect(shown).toHaveTextContent('It is not shown again');
    expect(bar()).toBeNull();
    await userEvent.click(within(shown).getByRole('button', { name: 'Done' }));
    expect(section()).not.toHaveTextContent(FAKE_SECRET);
    expect(puts).toHaveLength(0);
  });

  it('AC-D4-17: a new secret and removing a secret ask first, since the old one stops working', async () => {
    const { secrets } = setup({ secretConfigured: true });
    const client = await within(section()).findByRole('group', { name: 'Client 1' });
    await userEvent.click(await within(client).findByRole('button', { name: 'Remove the secret of ios-app…' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Remove the secret of ios-app?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(secrets).toHaveLength(0);
    await userEvent.click(within(client).getByRole('button', { name: 'Remove the secret of ios-app…' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove secret' }));
    await waitFor(() => {
      expect(secrets.map((request) => request.method)).toEqual(['DELETE']);
    });
    await userEvent.click(within(client).getByRole('button', { name: 'Make a new secret for ios-app…' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Make a new secret for ios-app?' })).getByRole('button', { name: 'Make a new secret' }));
    expect(await within(section()).findByRole('status', { name: 'New client secret' })).toHaveTextContent(FAKE_SECRET);
  });

  it('AC-D4-17: a role below admin sees the mock read-only, without secret buttons that work', async () => {
    setup({ role: 'editor', team: true });
    expect(await within(section()).findByRole('switch', { name: 'OAuth mock' })).toBeDisabled();
    expect(within(section()).getByRole('button', { name: 'Add client' })).toBeDisabled();
    expect(await within(section()).findByRole('button', { name: 'Make a client secret for ios-app' })).toBeDisabled();
    expect(within(section()).getByRole('group', { name: 'Who can issue tokens' })).toHaveTextContent('Editors and admins on this team server can also issue a token');
  });
});
