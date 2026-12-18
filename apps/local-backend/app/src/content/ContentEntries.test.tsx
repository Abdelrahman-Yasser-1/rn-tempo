import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentConfig, ContentTypeDef, EntryDetail, EntrySummary, HttpRequest } from '../api/types';
import { ToastProvider } from '../components';
import { GuideContext } from '../guide/context';
import { RoleProvider } from '../hooks/team';
import { adminRoutes, makeApi, renderWithApi, reply, RUNNING, type RouteHandler } from '../test/fakeApi';
import { ContentEntries } from './ContentEntries';
import { ContentPlace } from './ContentPlace';

const config: ContentConfig = { mount: '/content', locales: ['en', 'ar'], defaultLocale: 'en', versionsKept: 10 };
const MEDIA_ID = 'a'.repeat(32);

const article: ContentTypeDef = {
  name: 'article',
  label: 'Article',
  localized: true,
  entries: 2,
  fields: [
    { name: 'title', type: 'string', required: true },
    { name: 'summary', type: 'text' },
    { name: 'body', type: 'richText' },
    { name: 'views', type: 'number' },
    { name: 'featured', type: 'boolean' },
    { name: 'publishedOn', type: 'date' },
    { name: 'kind', type: 'enum', enumValues: ['news', 'tip'] },
    { name: 'cover', type: 'media' },
    { name: 'meta', type: 'json' },
    { name: 'tags', type: 'list' },
  ],
};
const home: ContentTypeDef = { name: 'home', label: 'Home', singleton: true, localized: false, entries: 1, fields: [{ name: 'headline', type: 'string' }] };

const summary = (id: number, over: Partial<EntrySummary> = {}): EntrySummary => ({
  id,
  type: 'article',
  slug: null,
  status: 'draft',
  publishAt: null,
  createdAt: '2026-11-18T08:00:00.000Z',
  updatedAt: '2026-11-18T09:00:00.000Z',
  version: 1,
  title: `Entry ${String(id)}`,
  locales: ['en'],
  ...over,
});
const detail = (over: Partial<EntryDetail> = {}): EntryDetail => ({
  id: 1,
  type: 'article',
  slug: 'hello',
  status: 'draft',
  publishAt: null,
  createdAt: '2026-11-18T08:00:00.000Z',
  updatedAt: '2026-11-18T09:00:00.000Z',
  version: 2,
  values: { en: { title: 'Hello', body: 'Some **bold** text' } },
  ...over,
});
const versions = [
  { version: 2, reason: 'save', savedAt: '2026-11-18T09:00:00.000Z', slug: 'hello', locales: ['en'] },
  { version: 1, reason: 'create', savedAt: '2026-11-18T08:00:00.000Z', slug: 'hello', locales: ['en'] },
];
const ENTRIES = [summary(1, { slug: 'hello', title: 'Hello', locales: ['en'] }), summary(2, { status: 'published', publishAt: '2026-11-18T09:00:00.000Z', locales: ['en', 'ar'] })];

interface Options {
  routes?: Record<string, RouteHandler>;
  types?: ContentTypeDef[];
  entries?: EntrySummary[];
  role?: 'viewer' | 'owner';
  showGuide?: (screen: string) => void;
}

function setup(options: Options = {}) {
  const seen: HttpRequest[] = [];
  const log = (answer: unknown): RouteHandler => (request) => (seen.push(request), answer);
  const types = options.types ?? [article, home];
  const entries = options.entries ?? ENTRIES;
  const api = makeApi({
    admin: adminRoutes({
      'GET /content/config': () => config,
      'GET /content/types': () => types,
      'GET /content/entries': () => ({ items: entries, total: entries.length, skip: 0, limit: 200 }),
      'GET /content/entries/:id': () => detail(),
      'GET /content/entries/:id/versions': () => ({ items: versions }),
      'GET /media': () => ({ items: [{ id: MEDIA_ID, url: `/media/${MEDIA_ID}`, originalName: 'cat.png', mime: 'image/png', size: 100, createdAt: '2026-11-18T08:00:00Z' }], total: 1, skip: 0, limit: 60 }),
      'GET /media/:id': () => ({ id: MEDIA_ID, url: `/media/${MEDIA_ID}`, originalName: 'cat.png', mime: 'image/png', size: 100, createdAt: '2026-11-18T08:00:00Z' }),
      'GET /definition': () => ({ name: 'shop', content: { mount: '/content', locales: ['en', 'ar'], defaultLocale: 'en' } }),
      'PUT /definition': log({ ok: true }),
      'POST /content/entries': log(detail({ id: 9, status: 'draft' })),
      'PUT /content/entries/:id': log(detail()),
      'POST /content/entries/:id/publish': log(detail({ status: 'published', publishAt: '2026-11-18T10:00:00.000Z' })),
      'POST /content/entries/:id/schedule': log(detail({ status: 'scheduled', publishAt: '2026-12-01T09:00:00.000Z' })),
      'POST /content/entries/:id/unpublish': log(detail({ status: 'draft' })),
      'POST /content/entries/:id/revert': log(detail({ version: 3 })),
      'DELETE /content/entries/:id': log({ id: 1 }),
      'POST /content/types': log({ ok: true }),
      'PUT /content/types/:name': log({ ok: true }),
      'DELETE /content/types/:name': log({ ok: true }),
      ...options.routes,
    }),
    mediaPreview: vi.fn(() => Promise.resolve(new ArrayBuffer(4))),
  });
  renderWithApi(
    <GuideContext value={options.showGuide ?? (() => undefined)}>
      <ToastProvider label="Notices" dismissLabel="Dismiss">
        <RoleProvider role={options.role ?? 'owner'}>
          <ContentEntries backend="/work/shop" />
        </RoleProvider>
      </ToastProvider>
    </GuideContext>,
    api,
  );
  return { api, seen };
}

const bodyOf = (request: HttpRequest | undefined): Record<string, unknown> => JSON.parse(request?.body ?? '{}') as Record<string, unknown>;
const calls = (seen: HttpRequest[]) => seen.map((request) => `${request.method} ${request.path}`);
const editor = (name: string) => screen.findByRole('complementary', { name });
const openHello = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Open Hello' }));
  return editor('Article entry 1');
};

beforeEach(() => {
  localStorage.clear();
});

describe('Content entries (T17.D2, design D1)', () => {
  it('AC-D2-80: the Content part of the place opens the Night Yard entries screen, not the earlier one', async () => {
    const api = makeApi({
      admin: adminRoutes({
        'GET /collections': () => [],
        'GET /content/config': () => config,
        'GET /content/types': () => [article],
        'GET /content/entries': () => ({ items: ENTRIES, total: 2, skip: 0, limit: 200 }),
      }),
    });
    renderWithApi(<ToastProvider label="Notices" dismissLabel="Dismiss"><ContentPlace backend={RUNNING} /></ToastProvider>, api);
    await userEvent.click(await screen.findByRole('button', { name: 'Content' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Article' })).toBeInTheDocument();
    expect(screen.getByText('2 entries · served at /content/article')).toBeInTheDocument();
    expect(document.querySelector('.content-legacy')).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Content types' })).toBeNull();
  });

  it('AC-D2-81: lists the types with their counts, and the entries with a status chip and the languages they miss', async () => {
    setup();
    const types = await screen.findByRole('navigation', { name: 'Content types' });
    expect(within(types).getByRole('button', { name: 'Article, 2 entries' })).toHaveAttribute('aria-current', 'page');
    expect(within(types).getByRole('button', { name: 'Home, 1 entry' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Entries 2' })).toHaveAttribute('aria-selected', 'true');
    const table = await screen.findByRole('table', { name: 'Entries of Article' });
    const rows = within(table).getAllByRole('row');
    expect(within(rows[1] as HTMLElement).getByRole('button', { name: 'Open Hello' })).toHaveAttribute('dir', 'auto');
    expect(within(rows[1] as HTMLElement).getByText('hello')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('Draft')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('missing: ar')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText('Published')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText('ar')).toHaveAttribute('dir', 'rtl');
    expect(within(rows[2] as HTMLElement).queryByText(/missing/)).toBeNull();
  });

  it('AC-D2-82: shows Scheduled with its time, and filters by status and search text through the engine', async () => {
    const { api } = setup({ entries: [summary(3, { status: 'scheduled', publishAt: '2026-12-01T09:00:00.000Z' })] });
    const table = await screen.findByRole('table', { name: 'Entries of Article' });
    expect(within(table).getByText('Scheduled')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'published');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search entries' }), 'hel');
    await waitFor(() => {
      const paths = vi.mocked(api.admin).mock.calls.map(([, request]) => request.path);
      expect(paths.some((path) => path.includes('status=published') && path.includes('q=hel') && path.includes('type=article'))).toBe(true);
    });
  });

  it('AC-D2-83: arrow keys move between types; a type that holds one entry cannot get a second, and one not translated says so', async () => {
    setup({ routes: { 'GET /content/entries': () => ({ items: [summary(5, { type: 'home', title: 'Hi' })], total: 1, skip: 0, limit: 200 }) } });
    const types = await screen.findByRole('navigation', { name: 'Content types' });
    within(types).getByRole('button', { name: 'Article, 2 entries' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(within(types).getByRole('button', { name: 'Home, 1 entry' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { level: 2, name: 'Home' })).toBeInTheDocument();
    expect(screen.getByText('1 entry · served at /content/home · holds one entry · only in en')).toBeInTheDocument();
    expect(screen.getByText(/holds one entry. Edit it/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New entry' })).toBeDisabled();
    expect(await screen.findByText('en only')).toBeInTheDocument();
  });

  it('AC-D2-84: with no types, the empty state makes the first one and links to the guide', async () => {
    const showGuide = vi.fn();
    const { seen } = setup({ types: [], entries: [], showGuide });
    expect(await screen.findByRole('heading', { name: 'No content types yet' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Learn more' }));
    expect(showGuide).toHaveBeenCalledWith('data');
    await userEvent.click(screen.getByRole('button', { name: 'New content type' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a content type' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'faq');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add type' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['POST /content/types']); });
    expect(bodyOf(seen[0])).toMatchObject({ name: 'faq', localized: true });
  });
});

describe('Content entries: the editor beside the list', () => {
  it('AC-D2-85: New entry has a control for every field type and creates the entry, then stays open on it', async () => {
    const { seen } = setup();
    await userEvent.click(await screen.findByRole('button', { name: 'New entry' }));
    const panel = await editor('New Article entry');
    expect(within(panel).getByLabelText('title · text *')).toHaveFocus();
    expect(within(panel).getByRole('textbox', { name: 'title · text' })).toHaveAttribute('aria-required', 'true');
    await userEvent.type(within(panel).getByLabelText('title · text *'), 'Hello world');
    await userEvent.type(within(panel).getByLabelText('summary · long text'), 'A short note');
    await userEvent.type(within(panel).getByLabelText('body · Markdown'), '# Title');
    await userEvent.type(within(panel).getByLabelText('views · number'), '12');
    await userEvent.selectOptions(within(panel).getByLabelText('featured · yes or no'), 'true');
    await userEvent.type(within(panel).getByLabelText('publishedOn · date'), '2026-11-17');
    await userEvent.selectOptions(within(panel).getByLabelText('kind · one of a list'), 'tip');
    await userEvent.type(within(panel).getByLabelText('meta · JSON'), '{{"a":1}');
    await userEvent.type(within(panel).getByLabelText('tags · list'), 'x{Enter}y');
    await userEvent.click(within(panel).getByRole('button', { name: 'Choose file…' }));
    const picker = screen.getByRole('dialog', { name: 'Choose a media file' });
    await userEvent.click(await within(picker).findByRole('button', { name: 'Use cat.png' }));
    expect(await within(panel).findByText('cat.png')).toBeInTheDocument();
    await userEvent.type(within(panel).getByLabelText('Slug · a readable address, optional'), 'hello-world');
    await userEvent.click(within(panel).getByRole('button', { name: 'Save draft' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['POST /content/entries']); });
    expect(bodyOf(seen[0])).toEqual({
      type: 'article',
      slug: 'hello-world',
      values: { en: { title: 'Hello world', summary: 'A short note', body: '# Title', views: 12, featured: true, publishedOn: '2026-11-17', kind: 'tip', cover: MEDIA_ID, meta: { a: 1 }, tags: ['x', 'y'] } },
    });
    const saved = await editor('Article entry 9');
    expect(within(saved).getByText('Draft saved.')).toBeInTheDocument();
    // UX-12: the editor is titled with the saved entry's title (the fake server's 'Hello'), not its number.
    expect(within(saved).getByRole('heading', { level: 3 })).toHaveTextContent(/^Hello$/);
  });

  it('AC-D2-86: names a number or JSON it cannot read and sends nothing; shows the engine message when it refuses a save', async () => {
    const { seen } = setup({ routes: { 'PUT /content/entries/:id': () => reply({ detail: 'slug: That slug is already used by another "article" entry.' }, 409) } });
    const panel = await openHello();
    await userEvent.type(within(panel).getByLabelText('views · number'), 'many');
    await userEvent.type(within(panel).getByLabelText('meta · JSON'), '{{nope');
    await userEvent.click(within(panel).getByRole('button', { name: 'Save draft' }));
    expect(await within(panel).findByText('Must be a number.')).toBeInTheDocument();
    expect(within(panel).getByText('Must be valid JSON.')).toBeInTheDocument();
    expect(within(panel).getByLabelText('views · number')).toHaveAttribute('aria-invalid', 'true');
    expect(seen).toHaveLength(0);
    await userEvent.clear(within(panel).getByLabelText('views · number'));
    await userEvent.clear(within(panel).getByLabelText('meta · JSON'));
    await userEvent.type(within(panel).getByLabelText('summary · long text'), 'x');
    await userEvent.click(within(panel).getByRole('button', { name: 'Save draft' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('already used');
  });

  it('AC-D2-87: a tab per language marks the default and a missing one; Arabic is edited right to left, and each language is saved', async () => {
    const { seen } = setup();
    const panel = await openHello();
    const tabs = within(panel).getByRole('tablist', { name: 'Languages' });
    const english = within(tabs).getByRole('tab', { name: 'en (default)' });
    expect(english).toHaveAttribute('aria-selected', 'true');
    expect(within(panel).getByLabelText('title · text *')).toHaveValue('Hello');
    expect(within(panel).getByLabelText('title · text *')).toHaveAttribute('dir', 'ltr');
    expect(within(panel).getByText('English · left to right')).toBeInTheDocument();
    english.focus();
    await userEvent.keyboard('{ArrowRight}');
    const arabic = within(tabs).getByRole('tab', { name: 'ar (missing)' });
    expect(arabic).toHaveFocus();
    expect(arabic).toHaveAttribute('aria-selected', 'true');
    expect(within(panel).getByText('العربية · right to left')).toBeInTheDocument();
    const title = within(panel).getByLabelText('title · text *');
    // The empty Arabic title shows the English one as a hint, holds nothing, and runs right to left.
    expect(title).toHaveValue('');
    expect(title).toHaveAttribute('placeholder', 'Hello');
    expect(title).toHaveAttribute('dir', 'rtl');
    expect(title).toHaveAttribute('lang', 'ar');
    expect(within(panel).getByLabelText('body · Markdown')).toHaveAttribute('dir', 'rtl');
    // A number keeps reading left to right.
    expect(within(panel).getByLabelText('views · number')).not.toHaveAttribute('dir');
    await userEvent.type(title, 'مرحبا');
    expect(within(tabs).getByRole('tab', { name: 'ar' })).toBeInTheDocument();
    await userEvent.click(within(tabs).getByRole('tab', { name: 'en (default)' }));
    expect(within(panel).getByLabelText('title · text *')).toHaveValue('Hello');
    expect(within(panel).getByText('Unsaved changes')).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Save draft' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['PUT /content/entries/1']); });
    expect(bodyOf(seen[0])).toEqual({ slug: 'hello', values: { en: { title: 'Hello', body: 'Some **bold** text' }, ar: { title: 'مرحبا' } } });
  });

  it('AC-M4: with nine locales every one is reachable, the open one is always a tab, and pa-Arab reads right to left', async () => {
    const nine = ['en', 'ar', 'fr', 'de', 'es', 'ja', 'pt-BR', 'pa-Arab', 'ku-Latn'];
    setup({ routes: { 'GET /content/config': () => ({ ...config, locales: nine }) } });
    const panel = await openHello();
    const tabs = within(panel).getByRole('tablist', { name: 'Languages' });
    expect(within(tabs).getAllByRole('tab').map((tab) => tab.getAttribute('data-locale'))).toEqual(nine.slice(0, 8));
    await userEvent.click(within(panel).getByRole('button', { name: 'More languages' }));
    const menu = await screen.findByRole('menu', { name: 'More languages' });
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['ku-Latn (missing)']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'ku-Latn (missing)' }));
    expect(within(tabs).getByRole('tab', { name: 'ku-Latn (missing)' })).toHaveAttribute('aria-selected', 'true');
    // The tab it replaced moves behind the menu, so nothing is lost.
    expect(within(tabs).queryByRole('tab', { name: /^pa-Arab/ })).toBeNull();
    await userEvent.click(within(panel).getByRole('button', { name: 'More languages' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'pa-Arab (missing)' }));
    expect(within(panel).getByLabelText('title · text *')).toHaveAttribute('dir', 'rtl');
    expect(within(panel).getByText(/right to left/)).toBeInTheDocument();
  });

  it('AC-M13: the Markdown body uses the text face in an Arabic locale, and the monospace face in English', async () => {
    setup();
    const panel = await openHello();
    const body = () => within(panel).getByLabelText('body · Markdown');
    expect(body()).toHaveClass('entries-mono');
    await userEvent.click(within(within(panel).getByRole('tablist', { name: 'Languages' })).getByRole('tab', { name: 'ar (missing)' }));
    expect(body()).toHaveAttribute('dir', 'rtl');
    expect(body()).not.toHaveClass('entries-mono');
    expect(body()).toHaveClass('entries-text');
    const css = readFileSync(join(__dirname, 'entries.css'), 'utf8');
    expect(/\.entries-panel \[dir='rtl'\]\s*\{[^}]*font-family:\s*var\(--md-ar\)/.test(css)).toBe(true);
  });

  it('AC-D2-88: removes a language that was saved and is now emptied (null), and drops a cleared field; ⌘S saves', async () => {
    const { seen } = setup({ routes: { 'GET /content/entries/:id': () => detail({ values: { en: { title: 'Hello', summary: 'S' }, ar: { title: 'مرحبا' } } }) } });
    const panel = await openHello();
    await userEvent.clear(within(panel).getByLabelText('summary · long text'));
    await userEvent.click(within(panel).getByRole('tab', { name: 'ar' }));
    const title = within(panel).getByLabelText('title · text *');
    await userEvent.clear(title);
    fireEvent.keyDown(title, { key: 's', metaKey: true });
    await waitFor(() => { expect(seen).toHaveLength(1); });
    expect(bodyOf(seen[0]).values).toEqual({ en: { title: 'Hello' }, ar: null });
  });

  it('AC-D2-89: a type that is not translated has no language tabs', async () => {
    setup({
      routes: {
        'GET /content/entries': () => ({ items: [summary(5, { type: 'home', title: 'Hi' })], total: 1, skip: 0, limit: 200 }),
        'GET /content/entries/:id': () => detail({ id: 5, type: 'home', values: { en: { headline: 'Hi' } } }),
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Home, 1 entry' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Open Hi' }));
    const panel = await editor('Home entry 5');
    expect(within(panel).queryByRole('tablist')).toBeNull();
    expect(within(panel).getByText('English · left to right · this type is not translated')).toBeInTheDocument();
    expect(within(panel).getByLabelText('headline · text')).toHaveValue('Hi');
  });

  it('AC-M23: UX-12 the entry sheet has a visible Back that closes it', async () => {
    setup();
    const panel = await openHello();
    const back = within(panel).getByRole('button', { name: 'Back to the entries' });
    expect(back).toHaveTextContent('Back');
    await userEvent.click(back);
    await waitFor(() => { expect(screen.queryByRole('complementary', { name: 'Article entry 1' })).toBeNull(); });
  });

  it('AC-D2-90: moving to another entry or closing with unsaved changes asks first; Esc closes', async () => {
    setup();
    const panel = await openHello();
    await userEvent.type(within(panel).getByLabelText('summary · long text'), 'unsaved');
    await userEvent.click(screen.getByRole('button', { name: 'Open Entry 2' }));
    const ask = screen.getByRole('alertdialog', { name: 'Discard changes to entry 1?' });
    await userEvent.click(within(ask).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('complementary', { name: 'Article entry 1' })).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Close entry 1' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Discard changes to entry 1?' })).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => { expect(screen.queryByRole('complementary', { name: 'Article entry 1' })).toBeNull(); });
    const again = await openHello();
    fireEvent.keyDown(within(again).getByLabelText('summary · long text'), { key: 'Escape' });
    await waitFor(() => { expect(screen.queryByRole('complementary', { name: 'Article entry 1' })).toBeNull(); });
  });
});

describe('Content entries: draft and publish', () => {
  it('AC-D2-91: Publish saves what changed, then publishes; the live entry offers Save changes and Unpublish', async () => {
    const { seen } = setup();
    const panel = await openHello();
    await userEvent.type(within(panel).getByLabelText('summary · long text'), 'More');
    await userEvent.click(within(panel).getByRole('button', { name: 'Publish' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['PUT /content/entries/1', 'POST /content/entries/1/publish']); });
    expect(await within(panel).findByText('Published. It is now in the public API.')).toBeInTheDocument();
    expect(within(panel).getByText('Published')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(within(panel).queryByLabelText('Publish at')).toBeNull();
    expect(within(panel).getByText(/saving changes updates the public API at once/)).toBeInTheDocument();
  });

  it('AC-D2-92: with nothing changed Publish only publishes; a needed field left empty stops it and shows the default language', async () => {
    const { seen } = setup({ routes: { 'GET /content/entries/:id': () => detail({ values: { en: { summary: 'x' } } }) } });
    const panel = await openHello();
    await userEvent.click(within(panel).getByRole('tab', { name: 'ar (missing)' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Publish' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Fill in title (en) before publishing.');
    expect(within(panel).getByRole('tab', { name: /^en/ })).toHaveAttribute('aria-selected', 'true');
    expect(seen).toHaveLength(0);
    await userEvent.type(within(panel).getByLabelText('title · text *'), 'T');
    await userEvent.click(within(panel).getByRole('button', { name: 'Save draft' }));
    await waitFor(() => { expect(seen).toHaveLength(1); });
    await userEvent.click(within(panel).getByRole('button', { name: 'Publish' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['PUT /content/entries/1', 'POST /content/entries/1/publish']); });
  });

  it('AC-D2-93: Schedule asks for a time and sends it as an ISO date-time; a scheduled entry offers Publish now and Cancel schedule', async () => {
    const { seen } = setup();
    const panel = await openHello();
    await userEvent.click(within(panel).getByRole('button', { name: 'Schedule' }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Pick the date and time');
    await userEvent.type(within(panel).getByLabelText('Publish at'), '2026-12-01T09:00');
    await userEvent.click(within(panel).getByRole('button', { name: 'Schedule' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['POST /content/entries/1/schedule']); });
    expect(bodyOf(seen[0]).publishAt).toBe(new Date('2026-12-01T09:00').toISOString());
    expect(await within(panel).findByText('Scheduled')).toBeInTheDocument();
    expect(within(panel).getByText(/^Goes live/)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Publish now' })).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Cancel schedule' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Cancel the schedule?' })).getByRole('button', { name: 'Cancel schedule' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['POST /content/entries/1/schedule', 'POST /content/entries/1/unpublish']); });
  });

  it('AC-D2-94: Unpublish asks first, then hides the entry', async () => {
    const { seen } = setup({ routes: { 'GET /content/entries/:id': () => detail({ status: 'published', publishAt: '2026-11-18T09:00:00.000Z' }) } });
    const panel = await openHello();
    expect(within(panel).getByText(/^Live since/)).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Unpublish' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Unpublish this entry?' })).getByRole('button', { name: 'Keep it' }));
    expect(seen).toHaveLength(0);
    await userEvent.click(within(panel).getByRole('button', { name: 'Unpublish' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Unpublish this entry?' })).getByRole('button', { name: 'Unpublish' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['POST /content/entries/1/unpublish']); });
    expect(await within(panel).findByText('Unpublished. It is hidden from the public API.')).toBeInTheDocument();
    expect(within(panel).getByText('Draft')).toBeInTheDocument();
  });

  it('AC-D2-95: lists the kept versions and reverts to an older one after a confirm', async () => {
    const { seen } = setup();
    const panel = await openHello();
    const list = await within(panel).findByRole('region', { name: 'Versions' });
    expect(within(list).getByText(/Version 2 · saved/)).toBeInTheDocument();
    expect(within(list).getByText('current')).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: 'Revert to version 2' })).toBeNull();
    await userEvent.click(within(list).getByRole('button', { name: 'Revert to version 1' }));
    expect(seen).toHaveLength(0);
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Revert to version 1?' })).getByRole('button', { name: 'Revert' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['POST /content/entries/1/revert']); });
    expect(bodyOf(seen[0])).toEqual({ version: 1 });
    expect(await within(panel).findByText('Reverted to version 1.')).toBeInTheDocument();
  });

  it('AC-D2-96: deleting an entry is confirmed, then the editor closes', async () => {
    const { seen } = setup();
    const panel = await openHello();
    await userEvent.click(within(panel).getByRole('button', { name: 'Delete entry' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Delete this entry?' })).getByRole('button', { name: 'Cancel' }));
    expect(seen).toHaveLength(0);
    await userEvent.click(within(panel).getByRole('button', { name: 'Delete entry' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Delete this entry?' })).getByRole('button', { name: 'Delete entry' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['DELETE /content/entries/1']); });
    await waitFor(() => { expect(screen.queryByRole('complementary', { name: 'Article entry 1' })).toBeNull(); });
  });

  it('AC-D2-97: Markdown is shown as text, never as HTML, in the preview', async () => {
    const hostile = ['<script>alert(1)</script>', '<img src=x onerror="alert(2)">', '[link](javascript:alert(4))', '**bold**'].join('\n\n');
    setup({ routes: { 'GET /content/entries/:id': () => detail({ values: { en: { title: 'T', body: hostile } } }) } });
    const panel = await openHello();
    const preview = await within(panel).findByRole('region', { name: 'Preview of body' });
    expect(preview).toHaveTextContent('<script>alert(1)</script>');
    expect(preview).toHaveTextContent('<img src=x onerror="alert(2)">');
    expect(preview.querySelector('script, img, a, iframe, object, embed, [onerror]')).toBeNull();
    expect(preview.querySelector('strong')?.textContent).toBe('bold');
  });
});

describe('Content types (T17.D2, design D7)', () => {
  const openType = async () => {
    await userEvent.click(await screen.findByRole('tab', { name: 'Fields and locales' }));
    return screen.findByRole('table', { name: 'Fields' });
  };

  it('AC-D2-98: shows each field with its type, whether it is translated and required; the locales with their direction; and publishing', async () => {
    setup({ routes: { 'GET /content/entries': (request) => (request.path.includes('status=scheduled') ? { items: [summary(4, { status: 'scheduled', title: 'Launch', publishAt: '2026-12-01T09:00:00.000Z' })], total: 1, skip: 0, limit: 200 } : { items: ENTRIES, total: 2, skip: 0, limit: 200 }) } });
    const fields = await openType();
    const title = within(fields).getByRole('row', { name: /^title/ });
    expect(within(title).getByText('Short text')).toBeInTheDocument();
    expect(within(title).getByText('Yes')).toBeInTheDocument();
    expect(within(title).getByText('Yes, to publish')).toBeInTheDocument();
    expect(within(within(fields).getByRole('row', { name: /^kind/ })).getByText('One of a list · 2 values')).toBeInTheDocument();
    const locales = screen.getByRole('list', { name: 'Locales' });
    const ar = within(locales).getAllByRole('listitem')[1] as HTMLElement;
    expect(within(ar).getByText('العربية')).toHaveAttribute('dir', 'rtl');
    expect(within(ar).getByText('right to left')).toBeInTheDocument();
    expect(within(within(locales).getAllByRole('listitem')[0] as HTMLElement).getByText('default')).toBeInTheDocument();
    expect(await screen.findByText(/^Next: .*, Launch$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit type' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New entry' })).toBeNull();
  });

  it('AC-D2-99: Add locale checks the code, then saves the locales through the definition, keeping the mount', async () => {
    const { seen } = setup();
    await openType();
    await userEvent.click(screen.getByRole('button', { name: '+ Add locale' }));
    const code = screen.getByRole('textbox', { name: 'Locale code' });
    await userEvent.type(code, 'ar{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('ar is already a locale.');
    expect(seen).toHaveLength(0);
    await userEvent.clear(code);
    await userEvent.type(code, 'fr');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['PUT /definition']); });
    expect(bodyOf(seen[0])).toEqual({ name: 'shop', content: { mount: '/content', locales: ['en', 'ar', 'fr'], defaultLocale: 'en' } });
    expect(await screen.findByText('Added fr. Localized types can be written in it now.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Make ar the default' }));
    await waitFor(() => { expect(seen).toHaveLength(2); });
    expect(bodyOf(seen[1]).content).toEqual({ mount: '/content', locales: ['en', 'ar'], defaultLocale: 'ar' });
  });

  it('AC-D2-100: removing a locale asks first, then names what the engine would delete before it repeats with confirm', async () => {
    const paths: string[] = [];
    setup({
      routes: {
        'PUT /definition': (request) => {
          paths.push(request.path);
          return request.path.includes('confirm=true') ? { ok: true } : reply({ detail: 'This change deletes data.', confirmRequired: true, lost: [{ kind: 'contentLocale', collection: '', locale: 'ar', rows: 3 }] }, 409);
        },
      },
    });
    await openType();
    await userEvent.click(screen.getByRole('button', { name: 'Remove ar' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Remove the locale ar?' })).getByRole('button', { name: 'Cancel' }));
    expect(paths).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Remove ar' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Remove the locale ar?' })).getByRole('button', { name: 'Remove locale' }));
    const loss = await screen.findByRole('dialog', { name: 'This deletes data' });
    expect(within(loss).getByText('Everything written in the language "ar" (3 translations)')).toBeInTheDocument();
    await userEvent.click(within(loss).getByRole('button', { name: 'Delete it' }));
    await waitFor(() => { expect(paths).toEqual(['/definition', '/definition?confirm=true']); });
    expect(await screen.findByText('Removed ar.')).toBeInTheDocument();
  });

  it('AC-D2-101: Edit fields changes the type; deleting the type is confirmed twice: what goes, then what the engine would lose', async () => {
    const deletes: string[] = [];
    const { seen } = setup({
      routes: {
        'DELETE /content/types/:name': (request) => {
          deletes.push(request.path);
          return request.path.includes('confirm=true') ? { ok: true } : reply({ detail: 'This change deletes data.', confirmRequired: true, lost: [{ kind: 'contentType', collection: 'article', rows: 2 }] }, 409);
        },
      },
    });
    await openType();
    await userEvent.click(screen.getByRole('button', { name: 'Edit fields' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit Article' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save type' }));
    await waitFor(() => { expect(calls(seen)).toEqual(['PUT /content/types/article']); });
    await userEvent.click(screen.getByRole('button', { name: 'Delete type' }));
    const first = screen.getByRole('dialog', { name: 'Delete the content type Article?' });
    await userEvent.click(within(first).getByRole('button', { name: 'Delete type' }));
    const loss = await screen.findByRole('dialog', { name: 'This deletes data' });
    expect(within(loss).getByText('The content type "article" and its 2 entries')).toBeInTheDocument();
    await userEvent.click(within(loss).getByRole('button', { name: 'Delete it' }));
    await waitFor(() => { expect(deletes).toEqual(['/content/types/article', '/content/types/article?confirm=true']); });
  });

  it('AC-D2-102: a viewer reads entries, types and locales without the controls that change them', async () => {
    const { seen } = setup({ role: 'viewer' });
    const panel = await openHello();
    expect(screen.queryByRole('button', { name: 'New entry' })).toBeNull();
    expect(screen.queryByRole('button', { name: '+ New type' })).toBeNull();
    expect(within(panel).getByText('You can read this entry. Editors and owners can change it.')).toBeInTheDocument();
    expect(within(panel).getByLabelText('title · text *')).toBeDisabled();
    expect(within(panel).queryByRole('button', { name: 'Save draft' })).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Revert to version 1' })).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Fields and locales' }));
    expect(await screen.findByRole('table', { name: 'Fields' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Add locale' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove ar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete type' })).toBeNull();
    expect(seen).toHaveLength(0);
  });
});
