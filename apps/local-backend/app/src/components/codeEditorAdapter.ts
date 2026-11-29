import type { EditorAdapter } from '../editor/adapter';
import { loadAdapter } from '../editor/load';

const registrations = new Map<string, () => Promise<unknown>>([
  ['javascript', () => import('monaco-editor/languages/definitions/javascript/register')],
  ['typescript', () => import('monaco-editor/languages/definitions/typescript/register')],
  ['xml', () => import('monaco-editor/languages/definitions/xml/register')],
  ['html', () => import('monaco-editor/languages/definitions/html/register')],
  ['css', () => import('monaco-editor/languages/definitions/css/register')],
  ['sql', () => import('monaco-editor/languages/definitions/sql/register')],
  ['graphql', () => import('monaco-editor/languages/definitions/graphql/register')],
  ['yaml', () => import('monaco-editor/languages/definitions/yaml/register')],
]);

/** Keep Monaco lazy and reuse the existing adapter's workers, schema and disposal. */
export async function loadCodeAdapter(language: string): Promise<EditorAdapter> {
  const adapter = await loadAdapter();
  if (language === 'json') return adapter;
  const register = registrations.get(language);
  await register?.();
  const selected = register || language === 'plaintext' ? language : 'plaintext';
  const { editor } = await import('monaco-editor/editor/editor.api');
  return {
    mount(host, options) {
      const before = new Set(editor.getModels());
      const handle = adapter.mount(host, options);
      const model = editor.getModels().find((candidate) => !before.has(candidate));
      if (model) editor.setModelLanguage(model, selected);
      return handle;
    },
  };
}
