import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ApiProvider } from '../api/context';
import type { Definition } from '../api/types';
import { ToastProvider } from '../components/Toast';
import { MocksScreen } from '../mocks/MocksScreen';
import { adminRoutes, makeApi, RUNNING } from '../test/fakeApi';

import { Skeleton } from './Skeleton';

const definition: Definition = { name: 'shop', basePath: '/api', endpoints: [{ id: 'get.products', type: 'static', method: 'GET', path: '/products', status: 200 }] };

function screenWith(client: QueryClient) {
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => definition,
      'GET /scenarios': () => ({ active: {}, endpoints: [] }),
      'GET /stats': () => ({ requestsPerMinute: 0, total: 0, errors: 0, errorRate: 0, collections: {}, endpoints: [] }),
      'GET /users': () => ({ users: [], total: 0, skip: 0, limit: 100 }),
    }),
  });
  return (
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>
        <ToastProvider label="Notices" dismissLabel="Dismiss">
          <MocksScreen backend={RUNNING} />
        </ToastProvider>
      </ApiProvider>
    </QueryClientProvider>
  );
}

describe('Skeleton', () => {
  it('names what it stands in for and is busy for assistive technology', () => {
    render(<Skeleton label="Reading the routes" variant="list" rows={4} />);
    const status = screen.getByRole('status', { name: 'Reading the routes' });
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status.querySelectorAll('.md-skel-row')).toHaveLength(4);
  });

  it('AC-M14: shows on the first load only, and a revisit with cached data skips it', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const first = render(screenWith(client));
    expect(screen.getByRole('status', { name: 'Reading the routes' })).toBeInTheDocument();
    expect(await screen.findByRole('listbox', { name: 'Routes' })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Reading the routes' })).toBeNull();
    first.unmount();
    render(screenWith(client));
    // The query cache already holds the definition, so the very first render has the rows.
    expect(screen.queryByRole('status', { name: 'Reading the routes' })).toBeNull();
    expect(screen.getByRole('listbox', { name: 'Routes' })).toBeInTheDocument();
  });

  it('AC-M14: no "Loading …" text is left in the app source outside tests', () => {
    const root = join(__dirname, '..');
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return walk(path);
        return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
      });
    const found = walk(root)
      .filter((path) => /['"`>]Loading[ …]/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(root, path));
    expect(found).toEqual([]);
  });
});
