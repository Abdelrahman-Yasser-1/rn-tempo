import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EditorAdapter } from '../editor/adapter';
import { fakeAdapter } from '../test/fakeEditor';

import { CodeEditor } from './CodeEditor';
import { loadCodeAdapter } from './codeEditorAdapter';

vi.mock('./codeEditorAdapter', () => ({ loadCodeAdapter: vi.fn() }));
beforeEach(() => { vi.mocked(loadCodeAdapter).mockResolvedValue(fakeAdapter); });
afterEach(() => { vi.restoreAllMocks(); });
async function ready() {
  await waitFor(() => { expect(document.querySelector('.md-code-editor-host textarea')).toBeInTheDocument(); });
  return screen.getByRole('textbox');
}
describe('CodeEditor', () => {
  it('AC-1: supplies a named editable textarea through the adapter', async () => { render(<CodeEditor label="Body" language="json" value="{}" onChange={() => undefined} />); expect(await ready()).toHaveAccessibleName('Body'); expect(screen.getByRole('textbox')).toHaveValue('{}'); });
  it('AC-2: reports edits to the owner', async () => { const change = vi.fn(); render(<CodeEditor label="Body" language="json" value="{}" onChange={change} />); fireEvent.input(await ready(), { target: { value: 'next' } }); expect(change).toHaveBeenCalledWith('next'); });
  it('AC-3: external values update without a change callback', async () => { const change = vi.fn(); const view = render(<CodeEditor label="Body" language="json" value="a" onChange={change} />); await ready(); view.rerender(<CodeEditor label="Body" language="json" value="b" onChange={change} />); expect(screen.getByRole('textbox')).toHaveValue('b'); expect(change).not.toHaveBeenCalled(); });
  it('AC-4: textarea adapter enforces read-only', async () => { render(<CodeEditor label="Body" language="json" readOnly value="{}" onChange={() => undefined} />); expect(await ready()).toHaveAttribute('readonly'); });
  it('AC-5: read-only never forwards a synthetic edit', async () => { const change = vi.fn(); render(<CodeEditor label="Body" language="json" readOnly value="{}" onChange={change} />); fireEvent.input(await ready(), { target: { value: 'bad' } }); expect(change).not.toHaveBeenCalled(); expect(screen.getByRole('textbox')).toHaveValue('{}'); });
  it('AC-6: language changes preserve the value and editor focus', async () => { const view = render(<CodeEditor label="Body" language="json" value="hello" onChange={() => undefined} />); const box = await ready(); box.focus(); view.rerender(<CodeEditor label="Body" language="plaintext" value="hello" onChange={() => undefined} />); expect(await ready()).toHaveValue('hello'); expect(screen.getByRole('textbox')).toHaveFocus(); expect(loadCodeAdapter).toHaveBeenLastCalledWith('plaintext'); });
  it('AC-7: unmount disposes the editor DOM and listeners', async () => { const change = vi.fn(); const view = render(<CodeEditor label="Body" language="json" value="{}" onChange={change} />); const box = await ready(); view.unmount(); expect(box).not.toBeInTheDocument(); fireEvent.input(box, { target: { value: 'late' } }); expect(change).not.toHaveBeenCalled(); });
  it('AC-8: latest callback receives edits without remounting', async () => { const before = vi.fn(); const after = vi.fn(); const view = render(<CodeEditor label="Body" language="json" value="{}" onChange={before} />); const box = await ready(); view.rerender(<CodeEditor label="Body" language="json" value="{}" onChange={after} />); fireEvent.input(box, { target: { value: 'new' } }); expect(screen.getByRole('textbox')).toBe(box); expect(after).toHaveBeenCalledWith('new'); expect(before).not.toHaveBeenCalled(); });
  it('AC-9: rejects an edit when the owner keeps the old value', async () => { render(<CodeEditor label="Body" language="json" value="{}" onChange={() => undefined} />); fireEvent.input(await ready(), { target: { value: 'rejected' } }); await act(async () => { await Promise.resolve(); }); expect(screen.getByRole('textbox')).toHaveValue('{}'); });
  it('AC-10: preserves a focused native fallback when the delayed adapter arrives', async () => { let resolve: (adapter: EditorAdapter) => void = () => undefined; vi.mocked(loadCodeAdapter).mockReturnValue(new Promise<EditorAdapter>((done) => { resolve = done; })); render(<CodeEditor label="Body" language="json" value="{}" onChange={() => undefined} />); screen.getByRole('textbox').focus(); await act(async () => { resolve(fakeAdapter); await Promise.resolve(); }); expect(await ready()).toHaveFocus(); });
  it('AC-11: a failed adapter load leaves a functional native fallback', async () => { const change = vi.fn(); vi.mocked(loadCodeAdapter).mockRejectedValue(new Error('offline')); render(<CodeEditor label="Body" language="json" value="{}" onChange={change} />); await act(async () => { await Promise.resolve(); }); fireEvent.change(screen.getByRole('textbox'), { target: { value: 'fallback' } }); expect(change).toHaveBeenCalledWith('fallback'); });
  it('AC-12: ignores late loading after unmount', async () => { let resolve: (adapter: EditorAdapter) => void = () => undefined; vi.mocked(loadCodeAdapter).mockReturnValue(new Promise<EditorAdapter>((done) => { resolve = done; })); const mount = vi.spyOn(fakeAdapter, 'mount'); const view = render(<CodeEditor label="Body" language="json" value="{}" onChange={() => undefined} />); view.unmount(); await act(async () => { resolve(fakeAdapter); await Promise.resolve(); }); expect(mount).not.toHaveBeenCalled(); });
});
