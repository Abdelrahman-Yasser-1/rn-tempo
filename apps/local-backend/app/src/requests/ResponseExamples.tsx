import { useState } from 'react';

import type { RunnerExample, RunnerExampleSaved, RunnerResponse } from '../api/admin-api.gen';
import { errorMessage } from '../lib/errors';
import { Modal } from '../ui/Modal';

import { formatSize, statusTone } from './model';
import { ResponseBody } from './ResponseBody';

/** An example as a response, so the body views (Pretty, Raw, Tree, Preview) show it the same way. */
export function exampleResponse(example: RunnerExample): RunnerResponse {
  return {
    url: '',
    status: example.status,
    statusText: example.statusText,
    headers: example.headers,
    encoding: 'utf8',
    body: example.body,
    size: new TextEncoder().encode(example.body).length,
    truncated: false,
    timing: { totalMs: 0 },
    redirects: [],
    via: 'network',
  };
}

const savedOn = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

/** Opens one of the request's examples in the response pane. */
export function ExamplePicker({
  examples,
  onOpen,
}: {
  examples: readonly RunnerExample[];
  onOpen: (name: string) => void;
}) {
  if (examples.length === 0) return null;
  return (
    <select
      className="runner-example-pick"
      aria-label="Open an example"
      value=""
      onChange={(event) => {
        if (event.target.value !== '') onOpen(event.target.value);
      }}
    >
      <option value="">Examples ({examples.length})</option>
      {examples.map((example) => (
        <option key={example.name} value={example.name}>
          {example.name}
        </option>
      ))}
    </select>
  );
}

/** A saved example shown in place of the last response, with its body and headers. */
export function ExampleView({
  example,
  onBack,
  remove,
}: {
  example: RunnerExample;
  onBack: () => void;
  remove?: ((name: string) => Promise<void>) | undefined;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const response = exampleResponse(example);
  return (
    <section className="runner-response" aria-label="Example">
      <div className="runner-response-head">
        <strong className={`runner-status ${statusTone(example.status)}`}>
          {example.status} {example.statusText}
        </strong>
        <span>Example “{example.name}”</span>
        <span aria-hidden="true">·</span>
        <span>{formatSize(response.size)}</span>
        {savedOn(example.savedAt) !== '' && (
          <span className="runner-muted">saved {savedOn(example.savedAt)}</span>
        )}
        <button type="button" className="runner-head-action" onClick={onBack}>
          Back to response
        </button>
        {remove !== undefined && (
          <button
            type="button"
            className="runner-head-action"
            onClick={() => {
              setConfirming(true);
            }}
          >
            Delete example
          </button>
        )}
      </div>
      {error !== null && (
        <p role="alert" className="runner-error">
          {error}
        </p>
      )}
      <div className="runner-view">
        <ResponseBody response={response} />
        <table className="runner-headers" aria-label="Example headers">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {example.headers.map((header, index) => (
              <tr key={index}>
                <td>{header.name}</td>
                <td>{header.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {confirming && remove !== undefined && (
        <Modal
          title={`Delete the example “${example.name}”?`}
          onClose={() => {
            setConfirming(false);
          }}
        >
          <div className="stack">
            <p>It is removed from the request’s file.</p>
            <div className="actions">
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  setConfirming(false);
                  remove(example.name).then(onBack, (failure: unknown) => {
                    setError(errorMessage(failure));
                  });
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}

/** Save as example (R8): keeps the response in the saved request's file, under a name. */
export function SaveExampleDialog({
  requestName,
  suggested,
  existing,
  save,
  onClose,
}: {
  requestName: string;
  suggested: string;
  existing: readonly RunnerExample[];
  save: (name: string) => Promise<RunnerExampleSaved>;
  onClose: () => void;
}) {
  const [name, setName] = useState(suggested);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<RunnerExampleSaved | null>(null);
  const trimmed = name.trim();
  const problem =
    trimmed === ''
      ? 'Give the example a name.'
      : trimmed.length > 100
        ? 'A name is at most 100 characters.'
        : null;
  const replaces = existing.some((example) => example.name === trimmed);
  if (saved !== null)
    return (
      <Modal title="Saved as an example" onClose={onClose}>
        <div className="stack">
          <p>
            {requestName} now keeps this response as “{trimmed}”. Open it from Examples beside the
            status.
          </p>
          {saved.leftOut.length > 0 && (
            <p className="runner-muted">
              Left out: {saved.leftOut.join(', ')}. They can carry a session or a key, and the file
              is committed with the folder.
            </p>
          )}
          <div className="actions">
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </Modal>
    );
  return (
    <Modal title="Save as example" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (problem !== null) return;
          setBusy(true);
          setError(null);
          save(trimmed).then(
            (result) => {
              setBusy(false);
              setSaved(result);
            },
            (failure: unknown) => {
              setBusy(false);
              setError(errorMessage(failure));
            },
          );
        }}
      >
        <p className="runner-muted">
          The status, headers and body are kept in {requestName}’s file, which is committed with the
          folder.
        </p>
        <label>
          Example name
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </label>
        {problem !== null && name !== '' && (
          <p className="runner-muted" role="status">
            {problem}
          </p>
        )}
        {replaces && problem === null && (
          <p className="runner-muted" role="status">
            This replaces the example named “{trimmed}”.
          </p>
        )}
        {error !== null && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={problem !== null || busy}>
            {busy ? 'Saving…' : replaces ? 'Replace' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
