import { fireEvent, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Framework } from '../lib/snippets';
import { adminRoutes, makeApi, renderWithApi, RUNNING } from '../test/fakeApi';
import { ConnectSheet } from './ConnectSheet';

// Only Flutter has a quick start page in this test, whatever the guide folder holds.
vi.mock('../guide/quickStarts', () => ({
  quickStartFor: (framework: Framework) =>
    framework === 'flutter'
      ? { id: 'quickstart-flutter', title: 'Flutter quick start', summary: 's', screens: ['connect'], keywords: [], level: 'basics', body: 'b', questions: [] }
      : undefined,
}));

const DEFINITION = { name: 'shop', port: 8556, https: true, endpoints: [{ method: 'GET', path: '/tasks' }], collections: [] };

it('AC-8 J8 links the picked framework to its quick start only when that page exists', async () => {
  const api = makeApi({ admin: adminRoutes({ 'GET /definition': () => DEFINITION, 'GET /settings/faults': () => ({ faults: {} }) }) });
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, api);
  const snippet = within(await screen.findByRole('region', { name: 'Snippet' }));
  expect(snippet.queryByText(/Step by step/)).not.toBeInTheDocument();
  fireEvent.change(snippet.getByRole('combobox', { name: 'Framework' }), { target: { value: 'flutter' } });
  expect(snippet.getByRole('button', { name: 'Flutter quick start' })).toBeInTheDocument();
  fireEvent.change(snippet.getByRole('combobox', { name: 'Framework' }), { target: { value: 'kotlin' } });
  expect(snippet.queryByRole('button', { name: 'Flutter quick start' })).not.toBeInTheDocument();
});

it('AC-M2: Connect adds the access key header when the backend is in Key mode', async () => {
  const api = makeApi({
    admin: adminRoutes({
      'GET /definition': () => ({ ...DEFINITION, publicAccess: 'key' }),
      'GET /settings/faults': () => ({ faults: {} }),
      'GET /access-key': () => ({ key: 'c'.repeat(64) }),
    }),
  });
  renderWithApi(<ConnectSheet backend={RUNNING} onClose={vi.fn()} />, api);
  const snippet = within(await screen.findByRole('region', { name: 'Snippet' }));
  fireEvent.change(snippet.getByRole('combobox', { name: 'Framework' }), { target: { value: 'curl' } });
  expect(await snippet.findByText(new RegExp(`x-tempo-access-key: ${'c'.repeat(64)}`))).toBeInTheDocument();
});
