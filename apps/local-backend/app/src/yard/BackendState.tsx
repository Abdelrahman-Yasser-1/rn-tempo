import type { BackendStatus, RunState } from '../api/types';
export const STATE_WORD: Record<RunState, string> = {
  running: 'Running',
  stopped: 'Stopped',
  error: 'Could not start',
  starting: 'Starting',
};
const SHAPE: Record<RunState, string> = { running: '●', stopped: '○', error: '◆', starting: '▲' };
export function BackendState({ state, word = false }: { state: RunState; word?: boolean }) {
  return (
    <span className={`signal-state ${state}`}>
      <span role="img" aria-label={STATE_WORD[state]}>
        {SHAPE[state]}
      </span>
      {word && <span aria-hidden="true"> {STATE_WORD[state]}</span>}
    </span>
  );
}
export const backendPort = (backend: BackendStatus) => backend.port ?? backend.configuredPort;
export function backendSubtitle(backend: BackendStatus): string {
  const port = backendPort(backend);
  const lines = {
    running: port === null ? 'running' : `running on :${port}`,
    stopped: port === null ? 'stopped' : `stopped (port ${port})`,
    error: 'could not start',
    starting: port === null ? 'starting' : `starting on :${port}`,
  };
  return `${backend.name}, ${lines[backend.state]}`;
}
