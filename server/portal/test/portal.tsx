import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Role } from 'api/contract/admin/roles.ts';
import { createMemoryRouter } from 'react-router';

import { cookieOf, addAdmin, PORTAL, startPortal } from '../../api/test/portal.ts';
import { App } from '../src/app/App.tsx';
import { routes } from '../src/app/routes.tsx';
import { createQueryClient } from '../src/shared/api/query-client.ts';

/** The real API, and a `fetch` that does what the browser and the proxy do: origin, cookie, address. */
export async function startBackend(env: Readonly<Record<string, string>> = {}) {
  const api = await startPortal(env);
  const server = createServer(api.app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const realFetch = globalThis.fetch;
  let cookie = '';
  globalThis.fetch = async (path, init) => {
    const headers = { ...(init?.headers as object), Origin: PORTAL, Cookie: cookie };
    const reply = await realFetch(`${address}${path as string}`, {
      method: init?.method ?? 'GET',
      headers,
      ...(typeof init?.body === 'string' ? { body: init.body } : {}),
    });
    const set = reply.headers.getSetCookie()[0];
    if (set !== undefined) {
      cookie = /Max-Age=0|1970/.test(set) ? '' : (set.split(';')[0] ?? '');
    }
    return reply;
  };
  return {
    api,
    /** Uses the cookie of a new admin with this role, as if they had signed in before. */
    async enter(role: Role) {
      const person = await addAdmin(api, role);
      cookie = await cookieOf(api, person);
      return person;
    },
    signOut() {
      cookie = '';
    },
    async stop() {
      globalThis.fetch = realFetch;
      server.close();
      server.closeAllConnections();
      await api.stop();
    },
  };
}

export type Backend = Awaited<ReturnType<typeof startBackend>>;

/** Opens the portal at an address. */
export function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(<App client={createQueryClient()} router={router} />);
  return { ...view, user: userEvent.setup(), router, path: () => router.state.location.pathname };
}

export const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
