import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { adminGet } from '../api/client';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import { useRole } from '../hooks/team';
import { errorMessage } from '../lib/errors';

type ExportKind = 'openapi' | 'postman' | 'archive';

/**
 * T17.H5: exports from the Endpoints screen. OpenAPI and Postman are files made from the definition; the archive is the
 * whole backend (the same backup as in Settings), so it needs the admin role, like the engine route.
 */
export function ExportMenu({ backend, name }: { backend: string; name: string }) {
  const api = useApi();
  const admin = atLeast(useRole(), 'admin');
  const [note, setNote] = useState<string | null>(null);
  const run = useMutation({
    mutationFn: async (kind: ExportKind): Promise<string | null> => {
      if (kind === 'archive') return api.exportSnapshot(backend);
      if (kind === 'openapi') return api.saveExport(`${name}-openapi`, 'json', `${JSON.stringify(await adminGet<unknown>(api, backend, '/openapi'), null, 2)}\n`);
      // A team server can't know its own public address, so the page tells it; a local engine knows its port.
      const route = api.team === null ? '/export/postman' : `/export/postman?origin=${encodeURIComponent(window.location.origin)}`;
      return api.saveExport(`${name}.postman_collection`, 'json', `${JSON.stringify(await adminGet<unknown>(api, backend, route), null, 2)}\n`);
    },
    onMutate: () => {
      setNote(null);
    },
    onSuccess: (saved) => {
      if (saved !== null) setNote(`Saved to ${saved}.`);
    },
  });
  return (
    <>
      <select
        aria-label="Export"
        value=""
        disabled={run.isPending}
        onChange={(event) => {
          const kind = event.target.value as ExportKind | '';
          if (kind !== '') run.mutate(kind);
        }}
      >
        <option value="">{run.isPending ? 'Exporting…' : 'Export…'}</option>
        <option value="openapi">OpenAPI document</option>
        <option value="postman">Postman collection</option>
        {admin ? <option value="archive">Backend archive (.zip)</option> : null}
      </select>
      {note === null ? null : (
        <span className="ok" role="status">
          {note}
        </span>
      )}
      {run.error === null ? null : <span className="error">{errorMessage(run.error)}</span>}
    </>
  );
}
