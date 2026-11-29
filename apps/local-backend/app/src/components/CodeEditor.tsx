import { useEffect, useRef } from 'react';

import { useDark } from '../design/useDark';
import type { EditorHandle } from '../editor/adapter';

import { loadCodeAdapter } from './codeEditorAdapter';
import './code-editor.css';

export type CodeEditorProps = Readonly<{
  label: string; language: string; value: string; onChange: (value: string) => void; readOnly?: boolean; dark?: boolean;
}>;
/** A controlled editor; loading failures retain an accessible native text editor. */
export function CodeEditor({ label, language, value, onChange, readOnly = false, dark: preferredDark }: CodeEditorProps) {
  const studioDark = useDark();
  const dark = preferredDark ?? studioDark;
  const host = useRef<HTMLDivElement>(null); const handle = useRef<EditorHandle | null>(null);
  const fallback = useRef<HTMLTextAreaElement>(null);
  const restoreFocus = useRef(false);
  const latest = useRef({ value, onChange, readOnly });
  useEffect(() => { latest.current = { value, onChange, readOnly }; }, [value, onChange, readOnly]);
  useEffect(() => {
    const native = fallback.current;
    const editorHost = host.current;
    let disposed = false; let unsubscribe: (() => void) | undefined;
    let mounted: EditorHandle | undefined;
    void loadCodeAdapter(language).then((adapter) => {
      if (disposed || !host.current) return;
      const focused = native === document.activeElement || (restoreFocus.current && document.activeElement === document.body);
      restoreFocus.current = false;
      mounted = adapter.mount(host.current, { value: latest.current.value, label, readOnly, dark, minimap: false });
      handle.current = mounted;
      // Native textarea adapters share the same read-only contract as Monaco.
      const textarea = host.current.querySelector('textarea');
      if (textarea) textarea.readOnly = readOnly;
      if (native) native.hidden = true;
      unsubscribe = mounted.onChange((next) => {
        if (latest.current.readOnly) { mounted?.setValue(latest.current.value); return; }
        latest.current.onChange(next);
        // If the owner rejects an edit, keep the surface controlled.
        queueMicrotask(() => { if (!disposed) mounted?.setValue(latest.current.value); });
      });
      if (focused) mounted.focus();
    }).catch(() => { /* The native fallback stays usable if Monaco cannot load. */ });
    return () => { restoreFocus.current = Boolean(editorHost?.contains(document.activeElement)); disposed = true; unsubscribe?.(); mounted?.dispose(); handle.current = null; if (native) native.hidden = false; };
  }, [label, language, readOnly, dark]);
  useEffect(() => { handle.current?.setValue(value); }, [value]);
  return <div className="md-code-editor" data-language={language}>
    <textarea ref={fallback} aria-label={label} value={value} readOnly={readOnly} onChange={(event) => { if (!readOnly) onChange(event.target.value); }} />
    <div className="md-code-editor-host" ref={host} />
  </div>;
}
