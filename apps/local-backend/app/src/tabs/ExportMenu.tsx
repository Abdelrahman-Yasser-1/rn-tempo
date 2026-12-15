import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { adminGet } from '../api/client';
import { useApi } from '../api/context';
import { atLeast } from '../api/team';
import { useRole } from '../hooks/team';
import { errorMessage } from '../lib/errors';
import { MenuButton } from '../ui/controls';

type ExportKind = 'openapi' | 'postman' | 'archive';

/**
 * T17.H5: exports from the Endpoints screen. OpenAPI and Postman are files made from the definition; the archive is the
 * whole backend (the same backup as in Settings), so it needs the admin role, like the engine route.
 */
export function ExportMenu({
  backend,
  name,
  label = 'Export',
  text,
  className,
  before = [],
  onBefore,
}: {
  backend: string;
  name: string;
  /** The button's accessible name. */
  label?: string;
  /** What the button shows; the label when absent. */
  text?: string;
  className?: string;
  /** Items listed above the export ones, such as Mocks' Import a file… (UX-7); each prefixes "Export" to its own. */
  before?: readonly { id: string; label: string }[];
  onBefore?: (id: string) => void;
}) {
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
      <MenuButton
        label={label}
        className={className}
        disabled={run.isPending}
        onSelect={(id) => {
          if (before.some((item) => item.id === id)) onBefore?.(id);
          else run.mutate(id as ExportKind);
        }}
        items={[
          ...before,
          ...[
            { id: 'openapi', label: 'OpenAPI document', mixed: 'Export OpenAPI document' },
            { id: 'postman', label: 'Postman collection', mixed: 'Export Postman collection' },
            ...(admin ? [{ id: 'archive', label: 'Backend archive (.zip)', mixed: 'Export backend archive (.zip)' }] : []),
          ].map((item) => ({ id: item.id, label: before.length === 0 ? item.label : item.mixed })),
        ]}
      >
        {run.isPending ? 'Exporting…' : (text ?? 'Export…')}
      </MenuButton>
      {note === null ? null : (
        <span className="ok" role="status">
          {note}
        </span>
      )}
      {run.error === null ? null : <span className="error">{errorMessage(run.error)}</span>}
    </>
  );
}
