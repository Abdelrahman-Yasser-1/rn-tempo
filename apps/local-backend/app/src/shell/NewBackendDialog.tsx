import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useApi, useCapabilities } from '../api/context';
import { slugify } from '../api/web';
import type { BackendStatus, CreatedBackend, FolderPick, Preset } from '../api/types';
import { BRAND } from '../brand';
import { useToast } from '../components/Toast';
import { errorMessage } from '../lib/errors';
import { markDemo } from '../guide/demo';
import { ImportDialog } from '../tabs/ImportDialog';
import { RadioGroup } from '../ui/controls';
import { Modal } from '../ui/Modal';
import { ErrorNote } from '../ui/bits';

/** The line for a backend that got another port than the one wanted, or `null`. */
export function portNotice(created: CreatedBackend): string | null {
  const change = created.portChange;
  return change === undefined || change === null ? null : `Port ${String(change.requested)} was taken, so ${created.name} uses ${String(change.assigned)}.`;
}

/** What a new backend starts with. "From OpenAPI" creates a blank backend, starts it and opens the import dialog. */
type Start = Preset | 'openapi';

const STARTS: { value: Start; title: string; note: string; hint: string }[] = [
  {
    value: 'empty',
    title: 'Blank',
    hint: '',
    note: 'Nothing yet. Add your own endpoints and data.',
  },
  {
    value: 'openapi',
    title: 'From OpenAPI',
    hint: '',
    note: 'Starts blank, then imports an OpenAPI or Swagger file. Each operation becomes an endpoint.',
  },
  {
    value: 'tempo-template',
    title: 'Mobile app',
    hint: ` (the ${BRAND.product.templateAppShortName} template)`,
    note: "Login, profile, 100 products and the rest of the template app's API, with a test user.",
  },
  {
    value: 'crud-starter',
    title: 'CRUD starter',
    hint: '',
    note: 'A tasks collection with three rows, and list, search, get, create, update and delete at /tasks.',
  },
  {
    value: 'shop-demo',
    title: 'Shop API demo',
    hint: ' (a sample to explore)',
    note: 'A small shop that uses every feature once, with saved requests and tests. Sign in as sam / sampass.',
  },
];

const presetOf = (start: Start): Preset => (start === 'openapi' ? 'empty' : start);

function StartChoices({ start, onChange }: { start: Start; onChange: (start: Start) => void }) {
  return (
    <RadioGroup
      name="preset"
      label="What it starts with"
      value={start}
      onChange={onChange}
      options={STARTS.map((option) => ({
        value: option.value,
        label: (
          <>
            <strong>{option.title}</strong>
            {option.hint}
          </>
        ),
        description: option.note,
      }))}
    />
  );
}

/** "From OpenAPI", after the blank backend exists: start it, then the usual import dialog. Either way it opens. */
function ImportAfterCreate({
  created,
  onDone,
}: {
  created: BackendStatus;
  onDone: (backend: BackendStatus) => void;
}) {
  const api = useApi();
  const started = useQuery({
    queryKey: ['start-for-import', created.path],
    queryFn: () =>
      created.state === 'running' ? Promise.resolve(created) : api.startBackend(created.path, null),
    retry: false,
    staleTime: Infinity,
  });
  if (started.data !== undefined) {
    const running = started.data;
    return (
      <ImportDialog
        backend={running.path}
        onClose={() => {
          onDone(running);
        }}
        onDone={() => {
          onDone(running);
        }}
      />
    );
  }
  return (
    <Modal
      title="Import an API file"
      onClose={() => {
        onDone(created);
      }}
    >
      {started.error === null ? (
        <p role="status">Starting {created.name}…</p>
      ) : (
        <>
          <p>
            {created.name} was created, but it didn&apos;t start, so nothing was imported yet. Once
            it runs, use Import in Endpoints.
          </p>
          <ErrorNote error={errorMessage(started.error)} />
          <div className="row end">
            <button
              type="button"
              className="primary"
              onClick={() => {
                onDone(created);
              }}
            >
              Open {created.name}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

/** Web: no folder dialog. The backend is a new folder, named after it, inside the server's backends directory. */
function NewWebBackendDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (backend: BackendStatus) => void;
}) {
  const api = useApi();
  const { addToast } = useToast();
  const [start, setStart] = useState<Start>('tempo-template');
  const [name, setName] = useState('');
  const [port, setPort] = useState('');
  const [created, setCreated] = useState<BackendStatus | null>(null);
  const portNumber =
    port === ''
      ? null
      : /^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535
        ? Number(port)
        : undefined;
  const folder = slugify(name);
  const create = useMutation({
    mutationFn: () => api.createBackend(folder, name.trim(), presetOf(start), portNumber ?? null),
    onSuccess: (backend) => {
      const notice = portNotice(backend);
      if (notice !== null) addToast({ message: notice });
      if (start === 'shop-demo') markDemo(backend.path);
      if (start === 'openapi') setCreated(backend);
      else onCreated(backend);
    },
  });

  if (created !== null) return <ImportAfterCreate created={created} onDone={onCreated} />;
  return (
    <Modal title="New backend" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() !== '' && portNumber !== undefined) create.mutate();
        }}
      >
        <p className="muted">
          In the browser a backend is a new folder inside the server&apos;s backends directory, so
          there is no folder to choose.
        </p>
        <div className="field-row">
          <label>
            Name
            <input
              value={name}
              autoFocus
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </label>
          <label>
            <span>Port <span className="muted">(optional)</span></span>
            <input
              className="short"
              inputMode="numeric"
              placeholder="a free one from 8443"
              value={port}
              aria-invalid={portNumber === undefined}
              onChange={(event) => {
                setPort(event.target.value);
              }}
            />
          </label>
        </div>
        {name.trim() === '' ? null : (
          <p className="muted">
            Folder: <code>{folder}</code>
          </p>
        )}
        <StartChoices start={start} onChange={setStart} />
        <ErrorNote error={create.error === null ? null : errorMessage(create.error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="primary"
            disabled={name.trim() === '' || portNumber === undefined || create.isPending}
          >
            Create backend
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Two steps: pick an empty folder, then pick what the backend starts with. */
export function NewBackendDialog(props: {
  onClose: () => void;
  onCreated: (backend: BackendStatus) => void;
}) {
  return useCapabilities().folderPicker ? (
    <NewDesktopBackendDialog {...props} />
  ) : (
    <NewWebBackendDialog {...props} />
  );
}

function NewDesktopBackendDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (backend: BackendStatus) => void;
}) {
  const api = useApi();
  const { addToast } = useToast();
  const [folder, setFolder] = useState<FolderPick | null>(null);
  const [start, setStart] = useState<Start>('tempo-template');
  const [name, setName] = useState('');
  const [port, setPort] = useState('');
  const [created, setCreated] = useState<BackendStatus | null>(null);

  const pick = useMutation({
    mutationFn: () => api.pickNewFolder(),
    onSuccess: (picked) => {
      if (picked === null) return;
      setFolder(picked);
      const last = picked.path.split('/').filter(Boolean).pop() ?? 'backend';
      setName((current) => (current === '' ? last : current));
    },
  });
  const portNumber =
    port === ''
      ? null
      : /^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535
        ? Number(port)
        : undefined;
  const create = useMutation({
    mutationFn: () => {
      if (folder === null) throw new Error('Choose a folder first.');
      return api.createBackend(
        folder.path,
        name.trim() === '' ? 'backend' : name.trim(),
        presetOf(start),
        portNumber ?? null,
      );
    },
    onSuccess: (backend) => {
      const notice = portNotice(backend);
      if (notice !== null) addToast({ message: notice });
      if (start === 'shop-demo') markDemo(backend.path);
      if (start === 'openapi') setCreated(backend);
      else onCreated(backend);
    },
  });
  const usable = folder !== null && folder.empty && !folder.hasBackend;

  if (created !== null) return <ImportAfterCreate created={created} onDone={onCreated} />;
  return (
    <Modal title="New backend" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (usable && portNumber !== undefined) create.mutate();
        }}
      >
        <fieldset className="step">
          <legend>Step 1. Choose a folder</legend>
          <p className="muted">
            The backend keeps its files here. The folder must be empty or new.
          </p>
          <div className="row">
            <button
              type="button"
              onClick={() => {
                pick.mutate();
              }}
            >
              {folder === null ? 'Choose folder…' : 'Choose another folder…'}
            </button>
            {folder === null ? null : <code className="path-chip">{folder.path}</code>}
          </div>
          {folder !== null && !folder.empty ? (
            <p className="error">That folder is not empty. Choose an empty or new folder.</p>
          ) : null}
          <ErrorNote error={pick.error === null ? null : errorMessage(pick.error)} />
        </fieldset>
        <fieldset className="step" disabled={!usable}>
          <legend>Step 2. Choose what it starts with</legend>
          <StartChoices start={start} onChange={setStart} />
          <div className="field-row">
            <label>
              Name
              <input
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            </label>
            <label>
              <span>Port <span className="muted">(optional)</span></span>
              <input
                className="short"
                inputMode="numeric"
                placeholder="a free one from 8443"
                value={port}
                aria-invalid={portNumber === undefined}
                onChange={(event) => {
                  setPort(event.target.value);
                }}
              />
            </label>
          </div>
        </fieldset>
        <ErrorNote error={create.error === null ? null : errorMessage(create.error)} />
        <div className="row end">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="primary"
            disabled={!usable || portNumber === undefined || create.isPending}
          >
            Create backend
          </button>
        </div>
      </form>
    </Modal>
  );
}
