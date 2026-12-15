import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';

import { adminSend } from '../api/client';
import { useApi, useCapabilities } from '../api/context';
import type { Definition, EndpointDef, ImportApplied, ImportPreview, ImportSource } from '../api/types';
import { HelpLink } from '../guide/HelpLink';
import { errorMessage } from '../lib/errors';
import { ErrorNote } from '../ui/bits';
import { ImportReview, importBody } from './ImportReview';
import { RouteForm } from './RouteForm';
import { Radio } from '../ui/controls';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
/** The name a pasted cURL command is kept under in the backend's import record. */
export const PASTED_CURL = 'pasted cURL';

export type AddTab = 'new' | 'import' | 'curl';
const TAB_TITLES: Record<AddTab, string> = { new: 'New route', import: 'Import a file', curl: 'Paste cURL' };

/** Whether pasted text is a cURL command, so a paste in Mocks opens Paste cURL with it. */
export const isCurl = (text: string): boolean => /^curl\s/i.test(text.trimStart());

/** Reads a source into a preview; the review then shows what it would do. */
function usePreview(backend: string) {
  const api = useApi();
  const [shown, setShown] = useState<{ source: ImportSource; preview: ImportPreview } | null>(null);
  const previewing = useMutation({
    mutationFn: async (source: ImportSource) => ({ source, preview: await adminSend<ImportPreview>(api, backend, 'POST', '/import/preview', importBody(source)) }),
    onSuccess: setShown,
  });
  return { shown, previewing, reset: () => { setShown(null); } };
}

interface SourceProps {
  backend: string;
  onCancel: () => void;
  onDone: (result: ImportApplied) => void;
}

/** Import a file: choose or drop an API file, or give its address, then review the preview. */
function ImportFile({ backend, onCancel, onDone }: SourceProps) {
  const api = useApi();
  const ids = useId();
  const { mode } = useCapabilities();
  const { shown, previewing, reset } = usePreview(backend);
  const [url, setUrl] = useState('');
  const [dragging, setDragging] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const pick = useMutation({
    mutationFn: () => api.pickApiFile(),
    onSuccess: (file) => {
      if (file !== null) previewing.mutate({ kind: 'file', name: file.name, text: file.text });
    },
  });
  const readDropped = async (file: File | undefined): Promise<void> => {
    if (file === undefined) return;
    if (file.size > MAX_FILE_BYTES) {
      setReadError('That file is larger than 8 MB.');
      return;
    }
    setReadError(null);
    previewing.mutate({ kind: 'file', name: file.name, text: await file.text() });
  };
  const onDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setDragging(false);
    void readDropped(event.dataTransfer.files[0]);
  };
  const error = [previewing.error, pick.error].find((item) => item !== null);

  return (
    <div className="mocks-import">
      <div className="mocks-import-source">
        <span className="mocks-label">Source</span>
        {shown === null ? (
          <>
            <button type="button" className="primary" disabled={pick.isPending || previewing.isPending} onClick={() => { pick.mutate(); }}>
              Choose a file…
            </button>
            {mode === 'web' ? (
              <div
                className={dragging ? 'mocks-drop dragging' : 'mocks-drop'}
                role="region"
                aria-label="Drop an API file here"
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => { setDragging(false); }}
                onDrop={onDrop}
              >
                Or drop the file here.
              </div>
            ) : null}
            <form
              className="mocks-field"
              onSubmit={(event) => {
                event.preventDefault();
                if (url.trim() !== '') previewing.mutate({ kind: 'url', url: url.trim() });
              }}
            >
              <label htmlFor={`${ids}-url`}>From URL</label>
              <input id={`${ids}-url`} type="url" placeholder="https://example.com/openapi.json" value={url} onChange={(event) => { setUrl(event.target.value); }} />
              <button type="submit" disabled={url.trim() === '' || previewing.isPending}>
                Preview
              </button>
            </form>
          </>
        ) : (
          <div className="mocks-import-file">
            <span>{shown.preview.source}</span>
            <span className="mocks-mono mocks-muted">{shown.preview.total} {shown.preview.total === 1 ? 'route' : 'routes'}</span>
          </div>
        )}
        <span className="mocks-label">Accepted</span>
        <p className="mocks-muted">
          OpenAPI 3.0 and 3.1, Swagger 2.0, Postman, Insomnia and Bruno collections, a Mockoon environment, a HAR file or a text file of cURL commands. Each
          request becomes a route; every documented or saved response becomes a scenario. <HelpLink page="import-collections">About collections</HelpLink>
        </p>
      </div>
      <div className="mocks-import-preview">
        <span className="mocks-label">Preview</span>
        {shown !== null ? (
          <ImportReview key={shown.preview.hash} backend={backend} source={shown.source} preview={shown.preview} onBack={reset} onCancel={onCancel} onDone={onDone} />
        ) : (
          <>
            {previewing.isPending ? <p role="status">Reading the file…</p> : <p className="mocks-muted">Choose a file to see what it adds, changes or deletes before anything is written.</p>}
            <ErrorNote error={readError ?? (error === undefined ? null : errorMessage(error))} />
            <div className="mocks-form-foot">
              <span className="mocks-form-buttons">
                <button type="button" onClick={onCancel}>Cancel</button>
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Paste cURL: one or more commands, read by the engine's cURL importer, then the same review. */
function PasteCurl({ backend, initial, onCancel, onDone }: SourceProps & { initial: string }) {
  const ids = useId();
  const { shown, previewing, reset } = usePreview(backend);
  const [text, setText] = useState(initial);
  const read = previewing.mutate;
  const started = useRef(false);
  // A paste in Mocks opens this tab with the command already read.
  useEffect(() => {
    if (started.current || initial.trim() === '') return;
    started.current = true;
    read({ kind: 'file', name: PASTED_CURL, text: initial });
  }, [initial, read]);

  if (shown !== null) {
    return <ImportReview key={shown.preview.hash} backend={backend} source={shown.source} preview={shown.preview} onBack={reset} onCancel={onCancel} onDone={onDone} />;
  }
  return (
    <form
      className="mocks-curl"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() !== '') read({ kind: 'file', name: PASTED_CURL, text });
      }}
    >
      <label className="mocks-label" htmlFor={`${ids}-curl`}>
        cURL commands
      </label>
      <textarea
        id={`${ids}-curl`}
        className="mocks-curl-text"
        rows={8}
        spellCheck={false}
        placeholder={"curl -X POST 'https://api.example.com/v1/orders' -H 'Content-Type: application/json' --data '{\"qty\":1}'"}
        value={text}
        onChange={(event) => { setText(event.target.value); }}
      />
      <p className="mocks-muted">One command or several, each starting with curl. Each becomes a route with its method and path; set its responses after.</p>
      {previewing.isPending ? <p role="status">Reading the commands…</p> : null}
      <ErrorNote error={previewing.error === null ? null : errorMessage(previewing.error)} />
      <div className="mocks-form-foot">
        <span className="mocks-form-buttons">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="submit" className="primary" disabled={text.trim() === '' || previewing.isPending}>
            Preview
          </button>
        </span>
      </div>
    </form>
  );
}

export interface AddRoutesProps {
  backend: string;
  definition: Definition;
  tab: AddTab;
  /** Pasted cURL text to read at once on the Paste cURL tab. */
  curl?: string;
  onTab: (tab: AddTab) => void;
  onClose: () => void;
  /** A route was added by hand, with its id. */
  onAdded: (id: string) => void;
  onImported: (result: ImportApplied) => void;
}

/** Add routes (E6), in the Mocks place beside the list: a new route from its kind, an imported API file with its preview, or pasted cURL. */
export function AddRoutes({ backend, definition, tab, curl = '', onTab, onClose, onAdded, onImported }: AddRoutesProps) {
  const ids = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className="mocks-detail mocks-add-routes" aria-labelledby={`${ids}-title`}>
      <div className="mocks-detail-head">
        <h2 id={`${ids}-title`} tabIndex={-1} ref={heading}>
          Add routes
        </h2>
        <div className="mocks-seg" role="radiogroup" aria-label="How to add">
          {(Object.keys(TAB_TITLES) as AddTab[]).map((id) => (
            <label key={id}>
              <Radio name={`${ids}-how`} checked={tab === id} onChange={() => { onTab(id); }} />
              <span>{TAB_TITLES[id]}</span>
            </label>
          ))}
        </div>
        <div className="mocks-actions">
          <button type="button" className="mocks-icon" aria-label="Close Add routes" onClick={onClose}>
            ✕
          </button>
        </div>
      </div>
      {tab === 'new' ? (
        <RouteForm backend={backend} definition={definition} mode={{ kind: 'add' }} onCancel={onClose} onSaved={onAdded} />
      ) : tab === 'import' ? (
        <ImportFile backend={backend} onCancel={onClose} onDone={onImported} />
      ) : (
        <PasteCurl key={curl} backend={backend} initial={curl} onCancel={onClose} onDone={onImported} />
      )}
    </section>
  );
}

export interface EditRouteProps {
  backend: string;
  definition: Definition;
  mode: { kind: 'edit' | 'copy'; endpoint: EndpointDef };
  onClose: () => void;
  onSaved: (id: string) => void;
}

/** Edit or Duplicate a route in the same place, with the same form as New route. */
export function EditRoute({ backend, definition, mode, onClose, onSaved }: EditRouteProps) {
  const ids = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const { endpoint } = mode;
  return (
    <section className="mocks-detail mocks-add-routes" aria-labelledby={`${ids}-title`}>
      <div className="mocks-detail-head">
        <h2 id={`${ids}-title`} tabIndex={-1} ref={heading}>
          {mode.kind === 'edit' ? 'Edit' : 'Duplicate'} <span className={`mocks-method ${endpoint.method.toLowerCase()}`}>{endpoint.method}</span>{' '}
          <span className="mocks-path">{endpoint.path}</span>
        </h2>
        <div className="mocks-actions">
          <button type="button" className="mocks-icon" aria-label={`Close ${mode.kind === 'edit' ? 'Edit' : 'Duplicate'}`} onClick={onClose}>
            ✕
          </button>
        </div>
      </div>
      <RouteForm key={`${mode.kind}:${endpoint.id}`} backend={backend} definition={definition} mode={mode} onCancel={onClose} onSaved={onSaved} />
    </section>
  );
}
