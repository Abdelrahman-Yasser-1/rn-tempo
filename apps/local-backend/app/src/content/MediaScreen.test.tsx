import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { HttpRequest, MediaUse, UploadProgress } from '../api/types';
import { ToastProvider } from '../components';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, RUNNING, type RouteHandler } from '../test/fakeApi';
import { ContentPlace } from './ContentPlace';
import { MediaScreen } from './MediaScreen';

const item = (id: string, name: string, mime: string, size = 1000) => ({ id, url: `/media/${id}`, originalName: name, mime, size, createdAt: '2026-11-18T08:00:00Z' });
const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const C = 'c'.repeat(32);
const D = 'd'.repeat(32);
const items = [item(A, 'tee-front.jpg', 'image/jpeg', 212 * 1024), item(B, 'logo.svg', 'image/svg+xml', 4096), item(C, 'report.pdf', 'application/pdf'), item(D, 'hero.mp4', 'video/mp4', 2048)];
const teeUses: MediaUse[] = [
  { kind: 'record', collection: 'products', id: 201, field: 'image', label: 'Tempo Tee' },
  { kind: 'entry', type: 'product', id: 4, field: 'media', title: 'Tempo Tee', status: 'published', locales: ['ar', 'en'] },
  { kind: 'record', collection: 'banners', id: 3, field: 'picture', label: null },
];

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:fake'), revokeObjectURL: vi.fn() }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(options: { role?: 'viewer' | 'owner'; routes?: Record<string, RouteHandler>; onOpen?: (use: MediaUse) => void } = {}) {
  const seen: HttpRequest[] = [];
  const api = makeApi({
    admin: adminRoutes({
      'GET /media': (request) => (seen.push(request), { items, total: items.length, skip: 0, limit: 60 }),
      'GET /media/usage': () => ({ files: 4, bytes: 4000, maxBytes: 1 }),
      'GET /media/:id/used-by': (request, params) => (seen.push(request), { uses: params.id === A ? teeUses : [] }),
      'DELETE /media/:id': (request) => (seen.push(request), { ok: true }),
      ...options.routes,
    }),
    mediaPreview: vi.fn(() => Promise.resolve(new ArrayBuffer(4))),
  });
  const onOpen = options.onOpen ?? vi.fn();
  const ui = (
    <ToastProvider label="Notices" dismissLabel="Dismiss">
      <RoleProvider role={options.role ?? 'owner'}>
        <MediaScreen backend={RUNNING} onOpen={onOpen} />
      </RoleProvider>
    </ToastProvider>
  );
  renderWithApi(ui, api);
  const writes = () => seen.filter((request) => request.method !== 'GET');
  return { api, seen, writes, onOpen, ui };
}
const inspector = () => screen.getByRole('complementary', { name: /^File / });

describe('Media (T17.D2, design D6)', () => {
  it('AC-D2-61: shows the files in a grid with name, size and type, and the first file beside it with type, size, date and URL', async () => {
    setup();
    expect(screen.getByRole('heading', { level: 2, name: 'Media' })).toBeInTheDocument();
    const grid = await screen.findByRole('list', { name: 'Files' });
    expect(await screen.findByText('4 files · 3.9 KB · served at /media')).toBeInTheDocument();
    expect(within(grid).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['tee-front.jpg, JPG, 212 KB', 'logo.svg, SVG, 4.0 KB', 'report.pdf, PDF, 1000 B', 'hero.mp4, MP4, 2.0 KB']);
    expect(within(grid).getByRole('button', { name: /^tee-front\.jpg/ })).toHaveAttribute('aria-pressed', 'true');
    const side = inspector();
    expect(side).toHaveAccessibleName('File tee-front.jpg');
    const facts = within(side).getAllByRole('definition').map((node) => node.textContent);
    expect(facts).toEqual(['image/jpeg', '212 KB', '2026-11-18', `/media/${A}`]);
    expect(screen.getByText('Drop files anywhere in this window to upload them.')).toBeInTheDocument();
  });

  it('AC-D2-62: Used by lists the records and entries that point at the selected file, and each row opens where it lives', async () => {
    const { seen, onOpen } = setup();
    const side = await screen.findByRole('complementary', { name: 'File tee-front.jpg' });
    expect(await within(side).findByRole('heading', { name: 'Used by · 3' })).toBeInTheDocument();
    const uses = within(side).getByRole('list', { name: /Used by/ });
    expect(within(uses).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'products · Tempo Tee · image→',
      'product (content) · Tempo Tee · media (ar, en)→',
      'banners · record 3 · picture→',
    ]);
    await userEvent.click(within(uses).getByRole('button', { name: 'Open the products table, record 201' }));
    expect(onOpen).toHaveBeenCalledWith(teeUses[0]);
    await userEvent.click(within(uses).getByRole('button', { name: 'Open the content entries, product entry 4' }));
    expect(onOpen).toHaveBeenLastCalledWith(teeUses[1]);
    await userEvent.click(screen.getByRole('button', { name: /^report\.pdf/ }));
    const next = screen.getByRole('complementary', { name: 'File report.pdf' });
    expect(await within(next).findByText('No record or content entry points at this file.')).toBeInTheDocument();
    expect(within(next).getByRole('heading', { name: 'Used by · 0' })).toBeInTheDocument();
    expect(seen.filter((request) => request.path.endsWith('/used-by')).map((request) => request.path)).toEqual([`/media/${A}/used-by`, `/media/${C}/used-by`]);
  });

  it('AC-D2-63: Delete asks first and names how many records use the file; Cancel sends nothing, the confirm deletes it', async () => {
    const { writes } = setup();
    const side = await screen.findByRole('complementary', { name: 'File tee-front.jpg' });
    await within(side).findByRole('heading', { name: 'Used by · 3' });
    await userEvent.click(within(side).getByRole('button', { name: 'Delete…' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete this file?' });
    expect(dialog).toHaveTextContent('tee-front.jpg (212 KB) is deleted for good. 3 records and entries point at it and will show a missing file.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writes()).toEqual([]);
    await userEvent.click(within(side).getByRole('button', { name: 'Delete…' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete file' }));
    await waitFor(() => { expect(writes().map((request) => `${request.method} ${request.path}`)).toEqual([`DELETE /media/${A}`]); });
    expect(await screen.findByText('Deleted tee-front.jpg.')).toBeInTheDocument();
  });

  it('AC-D2-64: a file nothing uses says so in the confirmation', async () => {
    setup();
    await userEvent.click(await screen.findByRole('button', { name: /^logo\.svg/ }));
    const side = screen.getByRole('complementary', { name: 'File logo.svg' });
    await within(side).findByRole('heading', { name: 'Used by · 0' });
    await userEvent.click(within(side).getByRole('button', { name: 'Delete…' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('logo.svg (4.0 KB) is deleted for good. No record or entry points at it.');
  });

  it('AC-D2-65: Upload… reports what was uploaded and keeps the files that were not on screen', async () => {
    const { api } = setup();
    vi.mocked(api.uploadMedia).mockResolvedValue({ uploaded: 2, failed: ['big.bin: it is larger than 512 MB'] });
    await userEvent.click(await screen.findByRole('button', { name: 'Upload…' }));
    expect(api.uploadMedia).toHaveBeenCalledWith('/work/shop');
    expect(await screen.findByText('Uploaded 2 files.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Not uploaded: big.bin: it is larger than 512 MB');
  });

  it('AC-D2-66: files dropped on the window are uploaded, with progress from Rust', async () => {
    let drop: (count: number) => void = () => undefined;
    let progress: (event: UploadProgress) => void = () => undefined;
    const api = makeApi({
      admin: adminRoutes({ 'GET /media': () => ({ items, total: 4, skip: 0, limit: 60 }), 'GET /media/usage': () => ({ files: 4, bytes: 4000, maxBytes: 1 }), 'GET /media/:id/used-by': () => ({ uses: [] }) }),
      mediaPreview: vi.fn(() => Promise.resolve(new ArrayBuffer(4))),
      onDropped: vi.fn((handler: (count: number) => void) => { drop = handler; return Promise.resolve(() => undefined); }),
      onUpload: vi.fn((handler: (event: UploadProgress) => void) => { progress = handler; return Promise.resolve(() => undefined); }),
      uploadDropped: vi.fn(() => Promise.resolve({ uploaded: 1, failed: [] })),
    });
    renderWithApi(<ToastProvider label="Notices" dismissLabel="Dismiss"><MediaScreen backend={RUNNING} onOpen={vi.fn()} /></ToastProvider>, api);
    await screen.findByRole('list', { name: 'Files' });
    await waitFor(() => { expect(api.onDropped).toHaveBeenCalled(); });
    act(() => { progress({ name: 'photo.jpg', sent: 50, total: 100, index: 0, count: 2 }); });
    expect(screen.getByRole('progressbar', { name: 'Uploading photo.jpg' })).toHaveAttribute('value', '50');
    expect(screen.getByText('photo.jpg (1 of 2)')).toBeInTheDocument();
    act(() => { drop(1); });
    expect(await screen.findByText('Uploaded 1 file.')).toBeInTheDocument();
    expect(api.uploadDropped).toHaveBeenCalledWith('/work/shop');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('AC-D2-67: the type filter and the search ask the engine, and no match says so', async () => {
    const { seen } = setup({ routes: { 'GET /media': (request) => ({ items: request.path.includes('q=zzz') ? [] : items, total: 4, skip: 0, limit: 60 }) } });
    await screen.findByRole('list', { name: 'Files' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'image');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search by name' }), 'zzz');
    expect(await screen.findByText('No file matches.')).toBeInTheDocument();
    expect(seen.length).toBeGreaterThan(0);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('AC-D2-68: previews images from bytes Rust sends, never an SVG, and loads a video only when asked', async () => {
    const { api } = setup();
    const grid = await screen.findByRole('list', { name: 'Files' });
    await waitFor(() => { expect(grid.querySelector('img')).toHaveAttribute('src', 'blob:fake'); });
    expect(document.querySelector('img[src*="svg"]')).toBeNull();
    expect(vi.mocked(api.mediaPreview).mock.calls.map(([, id]) => id).every((id) => id === A)).toBe(true);
    await userEvent.click(within(grid).getByRole('button', { name: /^hero\.mp4/ }));
    const side = screen.getByRole('complementary', { name: 'File hero.mp4' });
    await userEvent.click(within(side).getByRole('button', { name: 'Load video' }));
    await waitFor(() => { expect(side.querySelector('video')).not.toBeNull(); });
    expect(vi.mocked(api.mediaPreview).mock.calls.map(([, id]) => id)).toContain(D);
  });

  it('AC-D2-69: Copy URL copies the address the app loads, and Download saves through Rust', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { api } = setup();
    vi.mocked(api.downloadMedia).mockResolvedValue('/Users/me/tee-front.jpg');
    const side = await screen.findByRole('complementary', { name: 'File tee-front.jpg' });
    await userEvent.click(within(side).getByRole('button', { name: `Copy URL https://localhost:8556/media/${A}` }));
    expect(writeText).toHaveBeenCalledWith(`https://localhost:8556/media/${A}`);
    await userEvent.click(within(side).getByRole('button', { name: 'Download' }));
    expect(api.downloadMedia).toHaveBeenCalledWith('/work/shop', A);
    expect(await within(side).findByText('Saved to /Users/me/tee-front.jpg.')).toBeInTheDocument();
  });

  it('AC-D2-70: arrow keys move between files, Delete asks about the focused one, and Esc closes the details', async () => {
    const { writes } = setup();
    const grid = await screen.findByRole('list', { name: 'Files' });
    within(grid).getByRole('button', { name: /^tee-front\.jpg/ }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(within(grid).getByRole('button', { name: /^logo\.svg/ })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(within(grid).getByRole('button', { name: /^hero\.mp4/ })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('complementary', { name: 'File hero.mp4' })).toBeInTheDocument();
    await userEvent.keyboard('{Delete}');
    expect(screen.getByRole('alertdialog', { name: 'Delete this file?' })).toHaveTextContent('hero.mp4');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writes()).toEqual([]);
    await userEvent.click(within(screen.getByRole('complementary')).getByRole('button', { name: 'Close the file details' }));
    expect(screen.queryByRole('complementary')).toBeNull();
    await userEvent.click(within(grid).getByRole('button', { name: /^report\.pdf/ }));
    within(screen.getByRole('complementary', { name: 'File report.pdf' })).getByRole('button', { name: 'Download' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('AC-D2-71: a viewer sees the files and what uses them, but no Upload or Delete', async () => {
    setup({ role: 'viewer' });
    const side = await screen.findByRole('complementary', { name: 'File tee-front.jpg' });
    expect(await within(side).findByRole('heading', { name: 'Used by · 3' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Upload…' })).toBeNull();
    expect(within(side).queryByRole('button', { name: 'Delete…' })).toBeNull();
    within(screen.getByRole('list', { name: 'Files' })).getByRole('button', { name: /^tee-front\.jpg/ }).focus();
    await userEvent.keyboard('{Delete}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('AC-D2-72: in the Content place, Media opens this screen and a Used by row opens its table or the content entries', async () => {
    const api = makeApi({
      admin: adminRoutes({
        'GET /collections': () => [{ name: 'products', rows: 1, fields: [{ name: 'title', type: 'string' }, { name: 'image', type: 'media' }] }, { name: 'banners', rows: 1, fields: [{ name: 'picture', type: 'media' }] }],
        'GET /media': () => ({ items, total: 4, skip: 0, limit: 60 }),
        'GET /media/usage': () => ({ files: 4, bytes: 4000, maxBytes: 1 }),
        'GET /media/:id/used-by': () => ({ uses: teeUses }),
        'GET /data/:name': () => ({ rows: [], total: 0, skip: 0, limit: 50 }),
        'GET /definition': () => ({ name: 'shop', collections: [], endpoints: [] }),
        'GET /content/types': () => [],
        'GET /content/config': () => ({ locales: ['en'], defaultLocale: 'en', mount: '/content' }),
        'GET /content/entries': () => ({ items: [], total: 0 }),
      }),
      mediaPreview: vi.fn(() => Promise.resolve(new ArrayBuffer(4))),
    });
    renderWithApi(<ToastProvider label="Notices" dismissLabel="Dismiss"><ContentPlace backend={RUNNING} /></ToastProvider>, api);
    await userEvent.click(await screen.findByRole('button', { name: 'Media' }));
    const side = await screen.findByRole('complementary', { name: 'File tee-front.jpg' });
    await userEvent.click(await within(side).findByRole('button', { name: 'Open the banners table, record 3' }));
    expect(screen.getByRole('button', { name: 'banners, 1 record' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 2, name: 'banners' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Media' }));
    await userEvent.click(await within(await screen.findByRole('complementary', { name: 'File tee-front.jpg' })).findByRole('button', { name: 'Open the content entries, product entry 4' }));
    expect(screen.getByRole('button', { name: 'Content' })).toHaveAttribute('aria-current', 'page');
  });
});
