import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadAdapter } from '../editor/load';
import { fakeAdapter } from '../test/fakeEditor';

import { loadCodeAdapter } from './codeEditorAdapter';

const { models, api } = vi.hoisted(() => {
  const models: object[] = [];
  return { models, api: { getModels: vi.fn(() => models), setModelLanguage: vi.fn() } };
});
vi.mock('../editor/load', () => ({ loadAdapter: vi.fn() }));
vi.mock('monaco-editor/editor/editor.api', () => ({ editor: api }));
vi.mock('monaco-editor/languages/definitions/javascript/register', () => ({}));
vi.mock('monaco-editor/languages/definitions/xml/register', () => ({}));
vi.mock('monaco-editor/languages/definitions/graphql/register', () => ({}));
const own = {};
beforeEach(() => {
  models.length = 0; models.push({});
  api.setModelLanguage.mockClear();
  vi.mocked(loadAdapter).mockResolvedValue({ mount(host, options) { models.push(own); return fakeAdapter.mount(host, options); } });
});
afterEach(() => { document.body.replaceChildren(); });
describe('CodeEditor language bridge', () => {
  it.each(['plaintext', 'javascript', 'xml', 'graphql'])('AC-13: applies %s only to its own new model', async (language) => {
    const adapter = await loadCodeAdapter(language);
    const host = document.createElement('div'); document.body.append(host);
    const handle = adapter.mount(host, { value: 'text', label: 'Body', dark: false, minimap: false });
    expect(api.setModelLanguage).toHaveBeenCalledExactlyOnceWith(own, language);
    expect(host.querySelector('textarea')).toHaveValue('text');
    handle.dispose(); expect(host).toBeEmptyDOMElement();
  });
  it('AC-14: unknown language IDs safely select plain text', async () => {
    const adapter = await loadCodeAdapter('unknown-language');
    const host = document.createElement('div');
    const handle = adapter.mount(host, { value: '', label: 'Body', dark: false, minimap: false });
    expect(api.setModelLanguage).toHaveBeenCalledExactlyOnceWith(own, 'plaintext'); handle.dispose();
  });
  it('AC-15: JSON retains the existing adapter language setup', async () => {
    const adapter = await loadCodeAdapter('json'); const host = document.createElement('div');
    const handle = adapter.mount(host, { value: '{}', label: 'Body', dark: false, minimap: false });
    expect(api.setModelLanguage).not.toHaveBeenCalled(); expect(host.querySelector('textarea')).toHaveValue('{}'); handle.dispose();
  });
});
