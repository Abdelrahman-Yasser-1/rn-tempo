import { useMutation, useQueryClient } from '@tanstack/react-query';

import { adminSend } from '../api/client';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { useToast } from '../components';
import { keys, useAdminQuery } from '../hooks/lb';
import { errorMessage } from '../lib/errors';
import { simulationOf, type Simulated } from '../settings/simulate';
import { Icon } from './Icon';

type NetworkPage = Pick<Simulated, 'network' | 'latency' | 'testMode'>;
type FaultsPage = Pick<Simulated, 'faults'> & { cors?: unknown };

/**
 * The simulation notice (S3, X5): while a running backend simulates anything, an amber bar under the title bar of every
 * place says what, with Open Simulate and, for admins, Turn off. It cannot be hidden. It reads the same admin routes the
 * old Network and Faults pages used, every few seconds, so a change from an agent or a teammate shows too. Turn off keeps
 * test mode and CORS, and its notice offers Undo.
 */
export function SimulationNotice({ backend, canManage, onOpen }: { backend: BackendStatus; canManage: boolean; onOpen: () => void }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const running = backend.state === 'running';
  const network = useAdminQuery<NetworkPage>(backend.path, '/settings/network', { enabled: running, refetchInterval: 5000 });
  const faults = useAdminQuery<FaultsPage>(backend.path, '/settings/faults', { enabled: running, refetchInterval: 5000 });
  const write = async (networkBody: NetworkPage, faultsBody: FaultsPage) => {
    await adminSend(api, backend.path, 'PUT', '/settings/network', networkBody);
    await adminSend(api, backend.path, 'PUT', '/settings/faults', faultsBody);
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.of(backend.path) });
  const report = (error: unknown) => {
    addToast({ message: errorMessage(error), tone: 'error' });
  };
  const turnOff = useMutation({
    mutationFn: async (before: { network: NetworkPage; faults: FaultsPage }) => {
      await write(before.network.testMode === true ? { testMode: true } : {}, before.faults.cors === undefined ? {} : { cors: before.faults.cors });
      return before;
    },
    onSuccess: (before) => {
      addToast({
        message: `Simulation is off. ${backend.name} answers normally.`,
        undo: {
          label: 'Undo',
          onClick: () => {
            void write(before.network, before.faults).then(refresh).catch(report);
          },
        },
      });
    },
    onError: report,
    onSettled: refresh,
  });
  if (!running || network.data === undefined || faults.data === undefined) return null;
  const parts = simulationOf({ ...network.data, ...faults.data });
  if (parts.length === 0) return null;
  const before = { network: network.data, faults: faults.data };
  return (
    <div className="yard-simbar" role="status" aria-label="Simulation">
      <Icon name="bolt" />
      <p>
        <strong>Simulating:</strong> {parts.join(' · ')}.{' '}
        {network.data.testMode === true ? 'Test mode is on, so a request gets these only when it asks for them.' : 'Every request from your app is affected.'}
      </p>
      <button type="button" className="yard-simbar-act" onClick={onOpen}>
        Open Simulate
      </button>
      {canManage ? (
        <button type="button" className="yard-simbar-act" disabled={turnOff.isPending} onClick={() => { turnOff.mutate(before); }}>
          Turn off
        </button>
      ) : null}
    </div>
  );
}
