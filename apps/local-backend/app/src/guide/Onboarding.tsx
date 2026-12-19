import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { useApi } from '../api/context';
import type { BackendStatus } from '../api/types';
import { keys } from '../hooks/lb';
import { useRequestLog } from '../hooks/useRequestLog';
import { addressRows } from '../lib/addresses';
import { errorMessage } from '../lib/errors';
import { QrCode } from '../ui/QrCode';
import { DevicesPanel } from '../yard/DevicesPanel';
import { SnippetsPanel } from '../yard/SnippetsPanel';
import type { ShowTarget } from './checklist';
import { createDemo, DEMO_NAME } from './demo';
import { callLine, FRAMEWORK_CHOICES, ONBOARDING_STEPS, readOnboarding, saveOnboarding, setupBackend, type OnboardingState } from './onboardingState';
import './guide.css';
import { Radio } from '../ui/controls';

/** The tour that Next steps offers once: Mocks, where most people start. */
const FIRST_TOUR: ShowTarget = { page: 'endpoints', place: 'mocks' };

/** Waits for the app's first request after this step opened, and names it once it comes. */
function FirstRequest({ backend }: Readonly<{ backend: BackendStatus }>) {
  const [since] = useState(() => Date.now());
  const log = useRequestLog(backend.path);
  const first = log.entries.find((entry) => entry.source !== 'shared' && Date.parse(entry.at) >= since);
  return (
    <p role="status" className={first === undefined ? 'signal-muted' : 'guide-onboarding-win'}>
      {first === undefined ? 'Waiting for the first request from your app…' : `Your app just called ${callLine(first.method, first.url)}.`}
    </p>
  );
}

/** The computer's network address for a running backend, for phone URLs. */
function useLan(backend: BackendStatus): string | null {
  const api = useApi();
  const certs = useQuery({
    queryKey: keys.admin(backend.path, 'certs'),
    queryFn: () => api.certInfo(backend.path),
    enabled: backend.state === 'running' && api.team === null,
  });
  return certs.data?.lan ?? null;
}

function Devices({ backend }: Readonly<{ backend: BackendStatus }>) {
  return <DevicesPanel backend={backend} lan={useLan(backend)} />;
}

function Connect({ backend }: Readonly<{ backend: BackendStatus }>) {
  const api = useApi();
  const running = backend.state === 'running';
  const lan = useLan(backend);
  const start = useMutation({ mutationFn: () => api.startBackend(backend.path, null) });
  if (!running)
    return (
      <>
        <p>Start {backend.name} so your app can reach it.</p>
        <button type="button" disabled={start.isPending} onClick={() => { start.mutate(); }}>Start {backend.name}</button>
        {start.isError && <p role="alert">{errorMessage(start.error)}</p>}
      </>
    );
  const phone = api.team === null ? addressRows(backend, lan).find((row) => row.label === 'Phone on Wi-Fi')?.url ?? null : null;
  return (
    <>
      <SnippetsPanel backend={backend} lan={lan} />
      {phone !== null && (
        <figure className="guide-onboarding-qr">
          <QrCode text={phone} label={`QR code for ${phone}`} size={120} />
          <figcaption>On a physical phone, scan this to open {phone}.</figcaption>
        </figure>
      )}
      <FirstRequest backend={backend} />
    </>
  );
}

/**
 * First-run setup on Home (T17.J2): five steps, skippable at any point and resumed from where it was left. Nothing on
 * a device changes until its own button is pressed.
 */
export function Onboarding({
  state,
  backends,
  canCreate,
  onCreate,
  onOpenFolder,
  onShowMe,
}: Readonly<{
  state: OnboardingState;
  backends: readonly BackendStatus[];
  canCreate: boolean;
  onCreate: () => void;
  onOpenFolder: () => void;
  onShowMe: (target: ShowTarget) => void;
}>) {
  const api = useApi();
  const id = useId();
  const step = state.step;
  // Once shown, setup stays until Finish or Skip, even after the first backend exists.
  useEffect(() => { if (readOnboarding() === null) saveOnboarding({}); }, []);
  const go = (next: number) => { saveOnboarding({ step: next }); };
  const finish = () => { saveOnboarding({ done: true }); };
  const sample = useMutation({
    mutationFn: () => createDemo(api),
    onSuccess: (made) => { if (made !== null) go(1); },
  });
  const backend = setupBackend(backends);
  const framework = state.framework ?? FRAMEWORK_CHOICES[0]?.id;
  const needsBackend = (
    <p>
      Make or open a backend first.{' '}
      <button type="button" className="signal-quiet" onClick={() => { go(0); }}>Back to Welcome</button>
    </p>
  );
  return (
    <section className="guide-onboarding" aria-labelledby={`${id}-title`} data-nudge="setup">
      <div className="guide-onboarding-head">
        <h2 id={`${id}-title`}>Set up</h2>
        <span className="signal-muted">
          Step {step + 1} of {ONBOARDING_STEPS.length}: {ONBOARDING_STEPS[step]}
        </span>
        <button type="button" className="signal-quiet" onClick={finish}>Skip setup</button>
      </div>
      {step === 0 && (
        <>
          <p>Mock the API your app needs, connect the app and see every call it makes.</p>
          <div className="signal-actions">
            <button type="button" className="primary" disabled={sample.isPending} onClick={() => { sample.mutate(); }}>
              Start with a sample project (recommended)
            </button>
            {canCreate && (
              <>
                <button type="button" onClick={() => { go(1); onCreate(); }}>Create my own</button>
                <button type="button" onClick={() => { go(1); onOpenFolder(); }}>Open my own</button>
              </>
            )}
          </div>
          <p className="signal-muted">The sample is the {DEMO_NAME}: a small shop that uses every feature once.</p>
          {sample.isPending && <p role="status">Making the {DEMO_NAME}…</p>}
          {sample.isError && <p role="alert">{errorMessage(sample.error)}</p>}
        </>
      )}
      {step === 1 && (
        <fieldset className="guide-onboarding-choices">
          <legend>What does your app use? It picks the snippet in Connect and the CORS check for web apps.</legend>
          {FRAMEWORK_CHOICES.map((choice) => (
            <label key={choice.id}>
              <Radio
                name={`${id}-framework`}
                checked={framework === choice.id}
                onChange={() => { saveOnboarding({ framework: choice.id }); }}
              />
              {choice.label}
            </label>
          ))}
        </fieldset>
      )}
      {step === 2 &&
        (backend === undefined ? needsBackend : api.team !== null ? (
          <p>Your team's server has its own HTTPS address, so there is nothing to trust on this computer.</p>
        ) : backend.state !== 'running' ? (
          <p>Start {backend.name} to check HTTPS on your devices, or go on and do it later from Connect.</p>
        ) : (
          <>
            <p>Each device needs to trust the local certificate authority once. Install it where a device says it isn't trusted.</p>
            <Devices backend={backend} />
          </>
        ))}
      {step === 3 && (backend === undefined ? needsBackend : <Connect backend={backend} />)}
      {step === 4 && (
        <>
          <p>You're set up. Get started on Home lists what to try next, and ticks each item as you use it.</p>
          <div className="signal-actions">
            <button type="button" className="primary" onClick={() => { finish(); onShowMe(FIRST_TOUR); }}>
              Take the Mocks tour
            </button>
            <button type="button" onClick={finish}>Finish</button>
          </div>
        </>
      )}
      {step > 0 && step < 4 && (
        <div className="signal-actions">
          <button type="button" onClick={() => { go(step - 1); }}>Back</button>
          <button type="button" className="primary" onClick={() => { if (step === 1 && state.framework === null && framework !== undefined) saveOnboarding({ framework }); go(step + 1); }}>
            Next
          </button>
        </div>
      )}
    </section>
  );
}
