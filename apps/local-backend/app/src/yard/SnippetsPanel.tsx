import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { adminSend } from '../api/client';
import { useApi, useCapabilities } from '../api/context';
import type { BackendStatus, Definition } from '../api/types';
import { StatusChip } from '../components/StatusChip';
import { useAdminQuery, useRefresh } from '../hooks/lb';
import { DEVICES_KEY, TRUST } from '../lib/devices';
import { errorMessage } from '../lib/errors';
import { HelpLink } from '../guide/HelpLink';
import { quickStartFor } from '../guide/quickStarts';
import {
  baseUrl,
  examplePath,
  FRAMEWORKS,
  isWeb,
  snippetFor,
  TARGETS,
  WEB_ORIGINS,
  type ClientTarget,
  type Framework,
} from '../lib/snippets';
import { preferredFramework } from '../guide/onboardingState';
import { CopyButton } from '../ui/CopyButton';
import { useAccessKey } from '../settings/AccessKey';

interface Cors {
  origins?: '*' | string[];
  credentials?: boolean;
  maxAge?: number;
}
interface FaultsPage {
  faults?: unknown;
  cors?: Cors;
}

/** Whether a page on `origin` may call the backend, in words. */
function corsLine(
  cors: Cors | undefined,
  origin: string | undefined,
): { text: string; allowed: boolean } {
  if (cors === undefined)
    return {
      text: 'CORS is off, so a web page on another origin cannot call this backend.',
      allowed: false,
    };
  const origins = cors.origins ?? '*';
  if (origins === '*') return { text: 'CORS allows every origin.', allowed: true };
  if (origin !== undefined && origins.includes(origin))
    return { text: `CORS allows ${origin}.`, allowed: true };
  return {
    text: `CORS allows ${origins.join(', ')}${origin === undefined ? '' : `, not ${origin}`}.`,
    allowed: origin === undefined,
  };
}

/** The web frameworks' extra lines: the CORS setting for the dev server's origin, and whether this Mac's browsers trust the CA. */
function WebChecks({ backend, framework }: { backend: BackendStatus; framework: Framework }) {
  const api = useApi();
  const { trustLocalDevices } = useCapabilities();
  const refresh = useRefresh(backend.path);
  const page = useAdminQuery<FaultsPage>(backend.path, '/settings/faults');
  const devices = useQuery({
    queryKey: DEVICES_KEY,
    queryFn: () => api.listDevices(),
    enabled: trustLocalDevices && backend.scheme === 'https',
  });
  const origin = WEB_ORIGINS[framework];
  const line = corsLine(page.data?.cors, origin);
  const allow = useMutation({
    mutationFn: async () => {
      if (origin === undefined || page.data === undefined) return;
      const cors = page.data.cors;
      const list = cors?.origins === undefined || cors.origins === '*' ? [] : cors.origins;
      // The page owns both keys: send the faults back as they are, and the CORS rules with the origin added.
      await adminSend(api, backend.path, 'PUT', '/settings/faults', {
        ...(page.data.faults === undefined ? {} : { faults: page.data.faults }),
        cors: { ...cors, origins: [...list, origin] },
      });
    },
    onSuccess: refresh,
  });
  const browsers = devices.data?.devices.find((device) => device.kind === 'browsers');
  const trust = browsers === undefined ? null : TRUST[browsers.trust];
  return (
    <div className="signal-web-checks">
      {page.data !== undefined && (
        <p>
          {line.text}{' '}
          {!line.allowed && origin !== undefined && (
            <button
              type="button"
              disabled={allow.isPending}
              onClick={() => {
                allow.mutate();
              }}
            >
              Allow {origin}
            </button>
          )}
        </p>
      )}
      {allow.isError && <p role="alert">{errorMessage(allow.error)}</p>}
      {trust && (
        <p className="signal-web-trust">
          Browsers on this Mac: <StatusChip tone={trust.tone} icon={trust.icon} text={trust.text} />
        </p>
      )}
    </div>
  );
}

/** A link to the picked framework's quick start in the guide (T17.J8), shown once that page exists. */
function QuickStart({ framework }: { framework: Framework }) {
  const page = quickStartFor(framework);
  if (page === undefined) return null;
  return (
    <p className="signal-muted">
      Step by step: <HelpLink page={page.id}>{page.title}</HelpLink>
    </p>
  );
}

/** "Connect your app" (T17.F3): pick the framework and where the app runs, then copy the snippet. */
export function SnippetsPanel({ backend, lan, networkOff = false }: { backend: BackendStatus; lan: string | null; networkOff?: boolean }) {
  const id = useId();
  const api = useApi();
  // Setup's framework choice (T17.J2) picks the first snippet; the person can change it here.
  const [framework, setFramework] = useState<Framework>(() => preferredFramework() ?? 'react-native');
  const [target, setTarget] = useState<ClientTarget>(() => FRAMEWORKS.find((item) => item.id === framework)?.target ?? 'ios-simulator');
  const definition = useAdminQuery<Definition>(backend.path, '/definition');
  const scheme = backend.scheme ?? 'https';
  const port = backend.port ?? backend.configuredPort ?? 8443;
  // A backend that listens on this Mac only has no phone target (M2); the others stay.
  const targets = networkOff ? TARGETS.filter((item) => item.id !== 'phone') : TARGETS;
  const shownTarget = networkOff && target === 'phone' ? 'mac' : target;
  const url = baseUrl(shownTarget, scheme, port, lan);
  const path = examplePath(definition.data?.endpoints ?? []);
  const keyMode = api.team === null && definition.data?.publicAccess === 'key';
  const accessKey = useAccessKey(backend, keyMode);
  const snippet = url === null ? null : snippetFor(framework, url, path, scheme === 'https', keyMode ? (accessKey.data?.key ?? 'YOUR_ACCESS_KEY') : undefined);
  return (
    <section className="signal-snippets" aria-labelledby={`${id}-heading`}>
      <div className="signal-section-heading">
        <h3 id={`${id}-heading`}>Snippet</h3>
      </div>
      <div className="row">
        <label>
          Framework
          <select
            value={framework}
            onChange={(event) => {
              const next = FRAMEWORKS.find((item) => item.id === event.target.value);
              if (next === undefined) return;
              setFramework(next.id);
              setTarget(next.target);
            }}
          >
            {FRAMEWORKS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Runs on
          <select
            value={shownTarget}
            onChange={(event) => {
              const next = TARGETS.find((item) => item.id === event.target.value);
              if (next !== undefined) setTarget(next.id);
            }}
          >
            {targets.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <QuickStart framework={framework} />
      {snippet === null ? (
        <p className="signal-muted">
          The phone address appears once this Mac is on a Wi-Fi or wired network.
        </p>
      ) : (
        <>
          {snippet.blocks.map((block) => (
            <figure className="signal-snippet" key={block.caption}>
              <figcaption>
                {block.caption} <CopyButton text={block.code} />
              </figcaption>
              <pre>
                <code>{block.code}</code>
              </pre>
            </figure>
          ))}
          {snippet.notes.map((note) => (
            <p className="signal-muted" key={note}>
              {note}
            </p>
          ))}
        </>
      )}
      {isWeb(framework) && <WebChecks backend={backend} framework={framework} />}
    </section>
  );
}
